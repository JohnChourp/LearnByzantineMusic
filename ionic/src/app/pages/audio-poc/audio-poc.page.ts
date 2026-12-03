import type { OnDestroy, OnInit } from '@angular/core';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Capacitor, type PluginListenerHandle } from '@capacitor/core';
import {
  IonBackButton,
  IonButton,
  IonButtons,
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardTitle,
  IonContent,
  IonHeader,
  IonInput,
  IonItem,
  IonLabel,
  IonRange,
  IonSegment,
  IonSegmentButton,
  IonTitle,
  IonToolbar,
} from '@ionic/angular';

import { AudioPocEngine, LookAheadMetronome } from '../../audio/audio-poc-engine';
import { IsonPlayer } from '../../audio/native/ison-player';
import type { ToneTimbreName } from '../../audio/tone-voice';
import { frequencyHz, moriaFromNi } from '../../audio/tuning';
import type { PitchEvent, ToneEvent } from '../../audio/worklet-messages';

/** One row of the gate's results table: a number per point and platform, or a person's verdict. */
export interface Measurement {
  point: number;
  label: string;
  value: number | string;
  unit: string;
  platform: string;
  at: string;
}

const STORAGE_KEY = 'lbm.audioPoc.measurements';

/** The diatonic ladder of the first mode, Νη to Νη', in μόρια from Νη (12-10-8-12-12-10-8). */
export const LADDER: readonly { name: string; moria: number }[] = [
  { name: 'Νη', moria: 0 },
  { name: 'Πα', moria: 12 },
  { name: 'Βου', moria: 22 },
  { name: 'Γα', moria: 30 },
  { name: 'Δι', moria: 42 },
  { name: 'Κε', moria: 54 },
  { name: 'Ζω', moria: 64 },
  { name: "Νη'", moria: 72 },
];

/**
 * The audio proof of concept (gate subtask 02, ClickUp 1amndjntq96), in debug builds only. Each card
 * measures one point of the gate on the device in hand and adds rows to a log that survives a restart
 * and exports as JSON for `ionic/docs/audio-poc.md`.
 */
@Component({
  selector: 'app-audio-poc',
  templateUrl: 'audio-poc.page.html',
  imports: [
    FormsModule,
    IonBackButton,
    IonButton,
    IonButtons,
    IonCard,
    IonCardContent,
    IonCardHeader,
    IonCardTitle,
    IonContent,
    IonHeader,
    IonInput,
    IonItem,
    IonLabel,
    IonRange,
    IonSegment,
    IonSegmentButton,
    IonTitle,
    IonToolbar,
  ],
})
export class AudioPocPage implements OnInit, OnDestroy {
  readonly engine = inject(AudioPocEngine);
  readonly ladder = LADDER;
  readonly platform = `${Capacitor.getPlatform()} · ${navigator.userAgent.match(/\(([^)]+)\)/)?.[1] ?? ''}`;

  readonly measurements = signal<Measurement[]>(load());
  readonly events = signal<string[]>([]);
  readonly status = signal('');
  readonly lastLatency = signal<number | null>(null);
  readonly pitchNow = signal<{ hz: number; moria: number; rms: number } | null>(null);
  readonly isonOn = signal(false);
  readonly metronomeBeat = signal(0);
  readonly metronomeRunning = signal(false);
  readonly exported = signal('');

  timbre: ToneTimbreName = 'CLEAN';
  transpose = 0;
  bpm = 110;
  onsetThreshold = 0.1;
  metronomeWithMic = false;

  private readonly pendingTouches = new Map<number, number>();
  private readonly unsubscribe: (() => void)[] = [];
  private pluginListener?: PluginListenerHandle;
  private onsets: number[] = [];
  private hiddenAt?: { wall: number; context: number };
  private backgroundTest = false;
  private metronome?: LookAheadMetronome;
  /** Context times of beats queued but not yet shown; mapped to the page clock when a frame reads them. */
  private beatTimes: number[] = [];
  private frameJitters: number[] = [];
  private listenBuffer?: PitchEvent[];
  /** The press whose finger is still down (0: none), and the voice it sounds. */
  private heldPress = 0;
  private pressCount = 0;
  private touchVoice?: string;

  ngOnInit(): void {
    this.unsubscribe.push(this.engine.onTone((event) => this.handleTone(event)));
    this.unsubscribe.push(this.engine.onPitch((event) => this.handlePitch(event)));
    document.addEventListener('visibilitychange', this.visibilityChanged);
    navigator.mediaDevices?.addEventListener?.('devicechange', this.deviceChanged);
    if (Capacitor.isNativePlatform()) {
      void IsonPlayer.addListener('interruption', (event) => this.log(`native ${event.kind}: ${event.detail}`)).then(
        (handle) => (this.pluginListener = handle),
      );
    }
  }

  ngOnDestroy(): void {
    this.unsubscribe.forEach((stop) => stop());
    document.removeEventListener('visibilitychange', this.visibilityChanged);
    navigator.mediaDevices?.removeEventListener?.('devicechange', this.deviceChanged);
    void this.pluginListener?.remove();
    this.releasePhthong();
    this.engine.stopTone('ison');
  }

  // ── Point 1: tones ──────────────────────────────────────────────────────────

  frequencyOf(moria: number): number {
    return frequencyHz(moria + this.transpose);
  }

  async pressPhthong(moria: number): Promise<void> {
    const pressedAt = performance.now();
    const press = ++this.pressCount;
    this.heldPress = press;
    const context = await this.ensureAudio();
    if (this.heldPress !== press) {
      // The finger lifted (or another press began) while the audio was starting: play nothing.
      return;
    }
    this.releasePhthong();
    this.heldPress = press;
    // Each press is its own voice, so a new press never cuts the previous one's fade-out short.
    const voice = `touch-${press}`;
    this.touchVoice = voice;
    const requestId = this.engine.startTone(voice, this.frequencyOf(moria), this.timbre, 1);
    this.pendingTouches.set(requestId, pressedAt);
    if (context.state !== 'running') {
      this.log(`context ${context.state} on press`);
    }
  }

  releasePhthong(): void {
    this.heldPress = 0;
    if (this.touchVoice) {
      this.engine.stopTone(this.touchVoice);
      this.touchVoice = undefined;
    }
  }

  /** Plays three reference pitches through the speaker and reads them back through the microphone. */
  async loopbackPitch(point: number): Promise<void> {
    await this.openMic();
    for (const step of [LADDER[0], LADDER[4], LADDER[7]]) {
      const expected = step.moria + this.transpose;
      const result = await this.playAndListen(frequencyHz(expected), 1.5);
      if (result.medianHz <= 0) {
        this.record(point, `loopback ${step.name}: no pitch heard`, 'none', '');
        continue;
      }
      this.record(point, `loopback ${step.name} error`, round(moriaFromNi(result.medianHz) - expected, 2), 'μόρια');
      if (result.latencyMs !== null) {
        this.record(point, `loopback ${step.name} out+in latency`, round(result.latencyMs, 1), 'ms');
      }
    }
  }

  // ── Point 2: ison under touch tones ─────────────────────────────────────────

  async toggleIson(): Promise<void> {
    await this.ensureAudio();
    if (this.isonOn()) {
      this.engine.stopTone('ison');
      this.isonOn.set(false);
      this.backgroundTest = false;
      return;
    }
    this.engine.startTone('ison', this.frequencyOf(0), 'SOFT', 0.5);
    this.isonOn.set(true);
  }

  // ── Point 3: metronome ──────────────────────────────────────────────────────

  async startMetronome(): Promise<void> {
    const context = await this.ensureAudio();
    if (this.metronomeWithMic) {
      await this.openMic();
    }
    this.onsets = [];
    this.beatTimes = [];
    this.frameJitters = [];
    const metronome = new LookAheadMetronome(this.engine, this.bpm, 4, (_index, time) => this.beatTimes.push(time));
    this.metronome = metronome;
    metronome.begin(context);
    this.metronomeRunning.set(true);
    const runSeconds = 60;
    const endAt = metronome.startTime + runSeconds + 0.05;
    const frame = (): void => {
      const now = performance.now();
      while (this.beatTimes.length > 0) {
        // Mapped now, not when queued: right after the context starts the output stamp is not valid yet,
        // and a NaN at the head of the queue would hold back every later beat.
        const beatAt = this.engine.toPerformanceMs(this.beatTimes[0]);
        const due = Number.isFinite(beatAt) ? now >= beatAt : context.currentTime >= this.beatTimes[0];
        if (!due) {
          break;
        }
        this.beatTimes.shift();
        if (Number.isFinite(beatAt)) {
          this.frameJitters.push(now - beatAt);
        }
        this.metronomeBeat.update((beat) => (beat % 4) + 1);
      }
      if (context.currentTime >= endAt || this.metronome !== metronome) {
        this.finishMetronome(metronome);
        return;
      }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }

  stopMetronome(): void {
    if (this.metronome) {
      this.finishMetronome(this.metronome, true);
    }
  }

  // ── Point 4: microphone ─────────────────────────────────────────────────────

  async toggleMic(): Promise<void> {
    if (this.engine.micOpen) {
      this.engine.stopMic();
      this.pitchNow.set(null);
      return;
    }
    await this.openMic();
  }

  setThreshold(value: number): void {
    this.onsetThreshold = value;
    this.engine.setOnsetThreshold(value);
  }

  // ── Point 5: background ─────────────────────────────────────────────────────

  async startBackgroundWebView(): Promise<void> {
    if (!this.isonOn()) {
      await this.toggleIson();
    }
    this.backgroundTest = true;
    this.status.set('Ισοκράτημα WebView: κλείσε την οθόνη για 60 s και άνοιξέ την ξανά.');
  }

  async startNativeIson(): Promise<void> {
    try {
      await IsonPlayer.start({ frequency: this.frequencyOf(0), timbre: 'SOFT', volume: 0.5 });
      this.record(5, 'native ison started', 'ok', '');
      this.status.set('Native ισοκράτημα: κλείσε την οθόνη, άκου, και σημείωσε το αποτέλεσμα.');
    } catch (error) {
      this.record(5, 'native ison start failed', String(error), '');
    }
  }

  async stopNativeIson(): Promise<void> {
    await IsonPlayer.stop().catch((error: unknown) => this.log(`native stop: ${String(error)}`));
  }

  // ── Point 6: interruptions ──────────────────────────────────────────────────

  async usePlaybackSession(): Promise<void> {
    const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
    if (session) {
      session.type = 'playback';
      this.record(6, 'navigator.audioSession.type', session.type, '');
    }
    if (Capacitor.isNativePlatform()) {
      try {
        const result = await IsonPlayer.usePlaybackSession();
        this.record(6, 'native audio session', result.category, '');
      } catch (error) {
        this.record(6, 'native audio session failed', String(error), '');
      }
    }
  }

  // ── Results ─────────────────────────────────────────────────────────────────

  verdict(point: number, label: string, ok: boolean): void {
    this.record(point, label, ok ? 'ναι' : 'όχι', 'verdict');
  }

  exportJson(): void {
    const json = JSON.stringify(this.measurements(), null, 2);
    this.exported.set(json);
    void navigator.clipboard?.writeText(json).then(
      () => this.status.set('Αντιγράφηκε στο πρόχειρο.'),
      () => this.status.set('Δεν αντιγράφηκε: αντέγραψε από το πλαίσιο.'),
    );
  }

  clearLog(): void {
    this.measurements.set([]);
    save([]);
  }

  // ── Internals ───────────────────────────────────────────────────────────────

  private async ensureAudio(): Promise<AudioContext> {
    const isNew = !this.engine.ctx;
    const context = await this.engine.ensureStarted();
    if (isNew) {
      context.addEventListener('statechange', () => this.log(`AudioContext ${context.state}`));
      this.record(1, 'sample rate', context.sampleRate, 'Hz');
      this.record(1, 'reported base+output latency', round(this.engine.reportedOutputLatencyMs(), 1), 'ms');
    }
    return context;
  }

  private async openMic(): Promise<void> {
    try {
      await this.engine.startMic();
      this.engine.setOnsetThreshold(this.onsetThreshold);
    } catch (error) {
      this.record(4, 'microphone refused', String(error), '');
      throw error;
    }
  }

  private handleTone(event: ToneEvent): void {
    if (event.type === 'heartbeat') {
      return;
    }
    const pressedAt = this.pendingTouches.get(event.requestId);
    if (pressedAt === undefined) {
      return;
    }
    this.pendingTouches.delete(event.requestId);
    const latency = this.engine.toPerformanceMs(event.contextTime) - pressedAt;
    if (Number.isFinite(latency) && latency >= 0) {
      this.lastLatency.set(round(latency, 1));
      this.record(1, 'touch → sound (estimated)', round(latency, 1), 'ms');
    }
  }

  private handlePitch(event: PitchEvent): void {
    if (event.type === 'onset') {
      this.onsets.push(event.contextTime);
      return;
    }
    if (event.frequency > 0) {
      this.pitchNow.set({
        hz: round(event.frequency, 2),
        moria: round(moriaFromNi(event.frequency), 2),
        rms: round(event.rms, 3),
      });
      this.listenBuffer?.push(event);
    }
  }

  private async playAndListen(
    frequency: number,
    seconds: number,
  ): Promise<{ medianHz: number; latencyMs: number | null }> {
    await this.ensureAudio();
    this.onsets = [];
    this.listenBuffer = [];
    let startedAt = Number.NaN;
    const stop = this.engine.onTone((event) => {
      if (event.type === 'rendering' && event.id === 'reference') {
        startedAt = event.contextTime;
      }
    });
    this.engine.startTone('reference', frequency, 'CLEAN', 1);
    await delay(seconds * 1000);
    this.engine.stopTone('reference');
    stop();
    await delay(300);
    const heard = (this.listenBuffer ?? [])
      .filter((e) => e.type === 'pitch' && e.contextTime > startedAt + 0.3 && e.contextTime < startedAt + seconds - 0.1)
      .map((e) => (e.type === 'pitch' ? e.frequency : 0))
      .filter((hz) => hz > 0)
      .sort((a, b) => a - b);
    this.listenBuffer = undefined;
    const onset = this.onsets.find((time) => time >= startedAt - 0.005);
    return {
      medianHz: heard.length > 0 ? heard[Math.floor(heard.length / 2)] : -1,
      latencyMs: onset !== undefined && Number.isFinite(startedAt) ? (onset - startedAt) * 1000 : null,
    };
  }

  private finishMetronome(metronome: LookAheadMetronome, stoppedEarly = false): void {
    if (this.metronome !== metronome) {
      return;
    }
    metronome.end();
    this.metronome = undefined;
    this.metronomeRunning.set(false);
    const leads = metronome.leads.map((s) => s * 1000);
    this.record(3, `beats queued${stoppedEarly ? ' (stopped early)' : ''}`, leads.length, '');
    if (leads.length > 0) {
      this.record(3, 'smallest queue lead', round(Math.min(...leads), 1), 'ms');
      this.record(3, 'beats queued late', leads.filter((lead) => lead < 0).length, '');
    }
    if (this.frameJitters.length > 0) {
      this.record(3, 'visual pulse delay (mean)', round(mean(this.frameJitters), 1), 'ms');
      this.record(3, 'visual pulse delay (max)', round(Math.max(...this.frameJitters), 1), 'ms');
    }
    if (this.metronomeWithMic && this.onsets.length > 2) {
      const interval = 60 / this.bpm;
      const offsets = this.onsets.map((time) => {
        const beat = Math.round((time - metronome.startTime) / interval);
        return (time - (metronome.startTime + beat * interval)) * 1000;
      });
      this.record(3, 'heard clicks', offsets.length, '');
      this.record(3, 'heard drift first→last', round(offsets[offsets.length - 1] - offsets[0], 2), 'ms');
      this.record(3, 'heard jitter (sd)', round(standardDeviation(offsets), 2), 'ms');
    }
  }

  private readonly visibilityChanged = (): void => {
    this.log(`visibility ${document.visibilityState}`);
    const context = this.engine.ctx;
    if (!this.backgroundTest || !context) {
      return;
    }
    if (document.visibilityState === 'hidden') {
      this.hiddenAt = { wall: Date.now(), context: context.currentTime };
      return;
    }
    if (this.hiddenAt) {
      const wall = (Date.now() - this.hiddenAt.wall) / 1000;
      const ran = context.currentTime - this.hiddenAt.context;
      this.record(5, 'WebView hidden for', round(wall, 1), 's');
      this.record(5, 'audio clock ran while hidden', round(ran, 1), 's');
      this.record(5, 'audio clock / wall clock', round(wall > 0 ? ran / wall : 0, 3), '');
      this.hiddenAt = undefined;
    }
  };

  private readonly deviceChanged = (): void => this.log('mediaDevices devicechange');

  private log(line: string): void {
    const entry = `${new Date().toISOString().slice(11, 23)} ${line}`;
    this.events.update((events) => [entry, ...events].slice(0, 50));
    this.record(6, 'event', line, '');
  }

  private record(point: number, label: string, value: number | string, unit: string): void {
    const row: Measurement = { point, label, value, unit, platform: this.platform, at: new Date().toISOString() };
    this.measurements.update((rows) => {
      const next = [...rows, row];
      save(next);
      return next;
    });
  }
}

function load(): Measurement[] {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]') as Measurement[];
  } catch {
    return [];
  }
}

function save(rows: Measurement[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(rows));
}

function round(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function mean(values: number[]): number {
  return values.reduce((sum, v) => sum + v, 0) / values.length;
}

function standardDeviation(values: number[]): number {
  const m = mean(values);
  return Math.sqrt(mean(values.map((v) => (v - m) ** 2)));
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
