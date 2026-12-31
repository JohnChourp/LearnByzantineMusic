import { Injectable, NgZone, inject } from '@angular/core';

import { beatsDue, beatTime, isDownbeat } from './metronome-schedule';
import type { ToneTimbreName } from './tone-voice';
import type { PitchCommand, PitchEvent, PitchWorkletEvent, ToneCommand, ToneEvent } from './worklet-messages';
import { detectPitch } from './yin';

/**
 * Owns the one AudioContext of the audio PoC (ClickUp 1amndjntq96) and the two worklets: the tone
 * synthesiser and the microphone pitch/onset reader. Everything is timed on the context clock;
 * `toPerformanceMs` maps it to `performance.now()` for comparisons with touch events and frames.
 */
@Injectable({ providedIn: 'root' })
export class AudioPocEngine {
  /** Seconds with nothing to play or hear before the context pauses: more than any silence of a normal use. */
  static readonly REST_AFTER_S = 10;
  /** The longest output delay believed: past it the browser's answer is a mistake. */
  static readonly LONGEST_LAG_MS = 1_000;

  private readonly zone = inject(NgZone);
  private context?: AudioContext;
  private starting?: Promise<AudioContext>;
  private tone?: AudioWorkletNode;
  private pitch?: AudioWorkletNode;
  /** What feeds [pitch], cut from it when the microphone closes. */
  private micSource?: MediaStreamAudioSourceNode;
  /** The microphone being opened, shared by every caller, so two quick starts never open two streams. */
  private micOpening?: Promise<void>;
  private micStream?: MediaStream;
  private nextRequestId = 1;
  private readonly toneListeners = new Set<(event: ToneEvent) => void>();
  private readonly pitchListeners = new Set<(event: PitchEvent) => void>();
  private readonly micLostListeners = new Set<() => void>();
  private clickBuffers?: { downbeat: AudioBuffer; beat: AudioBuffer };
  /** When something last used the engine, on the context clock. */
  private lastUse = 0;
  /** Paused by [restWhenUnused]. Kept apart from `context.state`, which may change only once the pause is done. */
  private resting = false;

  get ctx(): AudioContext | undefined {
    return this.context;
  }

  /** Creates the context on the first user gesture (browsers refuse to start audio before one). */
  async ensureStarted(): Promise<AudioContext> {
    // One start in progress, shared by every caller, so two quick first actions build one context.
    this.starting ??= this.create().catch((error: unknown) => {
      this.starting = undefined;
      throw error;
    });
    const context = await this.starting;
    this.keepAwake();
    if (context.state !== 'running') {
      await context.resume();
    }
    return context;
  }

  /**
   * Something uses the engine now, sounding or not (a silent metronome still counts on the context clock): it does not
   * pause, and wakes if it had.
   */
  keepAwake(): void {
    if (!this.context) return;
    this.lastUse = this.context.currentTime;
    if (!this.resting) return;
    this.resting = false;
    void this.context.resume().catch(() => undefined);
  }

  /**
   * Pauses the context once nothing has used it for [REST_AFTER_S], as the native player closes its track on stop
   * (ClickUp 1amndjnwf24). Left running it plays silence: Android keeps the output open, up to 30 s by the WebView's
   * own rule, and with no end while a microphone reader is there. Asked on the tone worklet's beat, once a second, and
   * judged by when the beat was sent: a busy page can hear one from before a tone long after the tone started.
   */
  private restWhenUnused(voices: number, sentAt: number): void {
    const context = this.context;
    if (!context || this.resting) return;
    if (voices > 0 || this.pitch || this.micOpening) {
      this.keepAwake();
    } else if (sentAt - this.lastUse >= AudioPocEngine.REST_AFTER_S) {
      this.resting = true;
      void context.suspend().catch(() => undefined);
    }
  }

  onTone(listener: (event: ToneEvent) => void): () => void {
    this.toneListeners.add(listener);
    return () => this.toneListeners.delete(listener);
  }

  onPitch(listener: (event: PitchEvent) => void): () => void {
    this.pitchListeners.add(listener);
    return () => this.pitchListeners.delete(listener);
  }

  /** [listener] runs when the open microphone is lost by itself: unplugged, refused from the settings, or taken. */
  onMicLost(listener: () => void): () => void {
    this.micLostListeners.add(listener);
    return () => this.micLostListeners.delete(listener);
  }

  /** Starts a voice and returns the request id its `rendering` event will carry. */
  startTone(id: string, frequency: number, timbre: ToneTimbreName, volume = 1): number {
    const requestId = this.nextRequestId++;
    this.keepAwake();
    this.send({ type: 'start', id, frequency, timbre, volume, requestId });
    return requestId;
  }

  retuneTone(id: string, frequency: number): void {
    this.send({ type: 'retune', id, frequency });
  }

  /** A sounding voice's level from now on, 0 … 1. */
  setToneVolume(id: string, volume: number): void {
    this.send({ type: 'volume', id, volume });
  }

  stopTone(id: string): void {
    this.send({ type: 'stop', id });
  }

  /** Opens the microphone (no echo cancellation or gain control: the pitch must be the raw one). */
  startMic(): Promise<void> {
    if (this.pitch) {
      return Promise.resolve();
    }
    this.micOpening ??= this.openMic().finally(() => {
      this.micOpening = undefined;
    });
    return this.micOpening;
  }

  private async openMic(): Promise<void> {
    const context = await this.ensureStarted();
    if (this.pitch) {
      return;
    }
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    });
    this.micStream = stream;
    // A track that ends by itself, not by `stopMic`, is a microphone lost: it is closed, so the next start opens anew.
    for (const track of stream.getAudioTracks()) {
      track.addEventListener('ended', () => {
        if (this.micStream !== stream) return;
        this.stopMic();
        this.zone.run(() => this.micLostListeners.forEach((listener) => listener()));
      });
    }
    const source = context.createMediaStreamSource(stream);
    const pitch = new AudioWorkletNode(context, 'lbm-pitch', { numberOfInputs: 1, numberOfOutputs: 0 });
    pitch.port.onmessage = (event) => this.emit(this.pitchListeners, toPitchEvent(event.data as PitchWorkletEvent));
    source.connect(pitch);
    this.micSource = source;
    this.pitch = pitch;
  }

  /**
   * Closes the microphone and its reader. The reader is cut from its source and from the listeners: left connected,
   * it went on reading the stopped stream and posting «no pitch» between the next reader's pitches. It is also told to
   * end: a reader that lives on is never freed, and keeps the WebView from closing a silent output (ClickUp 1amndjnwf24).
   */
  stopMic(): void {
    this.micSource?.disconnect();
    this.micSource = undefined;
    if (this.pitch) {
      this.pitch.port.onmessage = null;
      this.pitch.port.postMessage({ type: 'close' } satisfies PitchCommand);
    }
    this.pitch?.disconnect();
    this.pitch = undefined;
    this.micStream?.getTracks().forEach((track) => track.stop());
    this.micStream = undefined;
  }

  get micOpen(): boolean {
    return this.pitch !== undefined;
  }

  setOnsetThreshold(value: number): void {
    this.pitch?.port.postMessage({ type: 'onsetThreshold', value });
  }

  /**
   * Queues one metronome click at an exact context time, at [volume] of its full level; the source it returns can still
   * be stopped.
   */
  scheduleClick(time: number, downbeat: boolean, volume = 1): AudioBufferSourceNode | undefined {
    if (!this.context || !this.clickBuffers) {
      return undefined;
    }
    this.keepAwake();
    const source = this.context.createBufferSource();
    source.buffer = downbeat ? this.clickBuffers.downbeat : this.clickBuffers.beat;
    if (volume === 1) {
      source.connect(this.context.destination);
    } else {
      const gain = this.context.createGain();
      gain.gain.value = volume;
      source.connect(gain).connect(this.context.destination);
    }
    source.start(time);
    return source;
  }

  /** Maps a context time (s) to `performance.now()` (ms) through the output timestamp. */
  toPerformanceMs(contextTime: number): number {
    const context = this.context;
    if (!context) {
      return Number.NaN;
    }
    const stamp = context.getOutputTimestamp();
    // Until the hardware has played a first buffer the stamp is all zeros, which would map every
    // context time to the page's start: report no value rather than a wrong one.
    if (!stamp.contextTime || !stamp.performanceTime) {
      return Number.NaN;
    }
    return stamp.performanceTime + (contextTime - stamp.contextTime) * 1000;
  }

  /**
   * How long from now a tone asked for now is heard, in ms: the worklet writes it at the context's present time, and the
   * output plays that later. 0 where the browser does not say.
   */
  heardInMs(): number {
    const ms = this.context ? this.toPerformanceMs(this.context.currentTime) - performance.now() : Number.NaN;
    return Number.isFinite(ms) ? Math.max(0, Math.min(AudioPocEngine.LONGEST_LAG_MS, ms)) : 0;
  }

  /** baseLatency + outputLatency in ms, as the browser reports them (0 where it reports nothing). */
  reportedOutputLatencyMs(): number {
    const context = this.context;
    if (!context) {
      return Number.NaN;
    }
    return ((context.baseLatency || 0) + (context.outputLatency || 0)) * 1000;
  }

  private async create(): Promise<AudioContext> {
    const context = new AudioContext({ latencyHint: 'interactive' });
    try {
      await context.audioWorklet.addModule('assets/worklets/tone-processor.js');
      await context.audioWorklet.addModule('assets/worklets/pitch-processor.js');
    } catch (error) {
      void context.close();
      throw error;
    }
    const tone = new AudioWorkletNode(context, 'lbm-tone', { numberOfInputs: 0, outputChannelCount: [1] });
    tone.port.onmessage = (event) => {
      const said = event.data as ToneEvent;
      if (said.type === 'heartbeat') this.restWhenUnused(said.voices, said.contextTime);
      this.emit(this.toneListeners, said);
    };
    tone.connect(context.destination);
    this.context = context;
    this.tone = tone;
    this.clickBuffers = { downbeat: this.clickBuffer(context, 1760), beat: this.clickBuffer(context, 1320) };
    return context;
  }

  private clickBuffer(context: AudioContext, hz: number): AudioBuffer {
    // 30 ms of a decaying sine: short and sharp like the native ToneGenerator beeps.
    const length = Math.round(context.sampleRate * 0.03);
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      const t = i / context.sampleRate;
      data[i] = 0.5 * Math.sin(2 * Math.PI * hz * t) * Math.exp(-t * 120);
    }
    return buffer;
  }

  private send(command: ToneCommand): void {
    this.tone?.port.postMessage(command);
  }

  private emit<T>(listeners: Set<(event: T) => void>, event: T): void {
    this.zone.run(() => listeners.forEach((listener) => listener(event)));
  }
}

/**
 * A look-ahead metronome on the context clock (gate point 3): a timer wakes every 25 ms and queues
 * the clicks of the next 100 ms at their absolute times. A late timer only shrinks the lead; it can
 * never move a click, which is the property the native `MetronomeSchedule` was written for.
 */
export class LookAheadMetronome {
  static readonly LOOK_AHEAD_S = 0.1;
  static readonly TICK_MS = 25;

  private timer?: ReturnType<typeof setInterval>;
  private start = 0;
  private next = 0;
  /** Lead (s) each beat had when it was queued; negative means it was queued late. */
  readonly leads: number[] = [];

  constructor(
    private readonly engine: AudioPocEngine,
    private readonly bpm: number,
    private readonly beats: number,
    private readonly onBeat: (index: number, time: number) => void,
  ) {}

  get startTime(): number {
    return this.start;
  }

  begin(context: AudioContext): void {
    this.start = context.currentTime + 0.2;
    this.next = 0;
    this.leads.length = 0;
    this.tick(context);
    this.timer = setInterval(() => this.tick(context), LookAheadMetronome.TICK_MS);
  }

  end(): void {
    clearInterval(this.timer);
    this.timer = undefined;
  }

  get running(): boolean {
    return this.timer !== undefined;
  }

  private tick(context: AudioContext): void {
    const now = context.currentTime;
    for (const index of beatsDue(this.start, this.bpm, this.next, now, LookAheadMetronome.LOOK_AHEAD_S)) {
      const time = beatTime(this.start, this.bpm, index);
      this.leads.push(time - now);
      this.engine.scheduleClick(time, isDownbeat(index, this.beats));
      this.onBeat(index, time);
      this.next = index + 1;
    }
  }
}

/** Runs YIN on a window the worklet posted; onsets pass through unchanged. */
export function toPitchEvent(event: PitchWorkletEvent): PitchEvent {
  if (event.type === 'onset') {
    return event;
  }
  let sum = 0;
  for (const sample of event.samples) {
    sum += sample * sample;
  }
  const rms = Math.sqrt(sum / event.samples.length);
  const frequency = rms > 0.005 ? detectPitch(event.samples, event.sampleRate) : -1;
  return { type: 'pitch', contextTime: event.contextTime, frequency, rms };
}
