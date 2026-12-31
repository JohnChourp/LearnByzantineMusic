import { Injectable, inject } from '@angular/core';
import { Capacitor } from '@capacitor/core';

import { AudioPocEngine } from './audio-poc-engine';
import { BackgroundIson } from './background-ison';
import { TouchTonePlayer, type TouchTonePlayerPlugin } from './native/touch-tone-player';
import { type ToneTimbreName, isPlayable } from './tone-voice';

/** The two voices the tones take in turn in the worklet, so that one fades out under the next. */
export const TOUCH_VOICES = ['touch-a', 'touch-b'] as const;

/** Who sounds the ison under a tone: the page itself, the phone's background service, or nobody. */
export type IsonUnder = 'page' | 'background' | null;

/**
 * Who plays a touch on the «8 Ήχοι» ladder (ClickUp 1amndjntq9b): the native [TouchTonePlayer] in the app, as gate 02
 * decided, and the Web Audio worklet in a browser, where there is no native side. One tone at a time, as the native
 * `PhthongTonePlayer`: a start replaces the tone before it.
 *
 * A tone over the ison plays where the ison plays, the page's worklet or the background service's stream, and on the
 * ison's φθόγγος it starts in step with it ([ToneMixer], `IsonWithTones`): from two players the two cancelled each other
 * by chance (ClickUp 1amndjnxxwj). It is for the απήχημα, which keeps its own time; a finger keeps the native player,
 * which answers sooner.
 */
@Injectable({ providedIn: 'root' })
export class TouchTones {
  private readonly engine = inject(AudioPocEngine);
  private readonly background = inject(BackgroundIson);
  private native: TouchTonePlayerPlugin | null = Capacitor.isNativePlatform() ? TouchTonePlayer : null;
  /** Each start and stop moves it, so a start in the worklet still waiting for its context is dropped by a later stop. */
  private session = 0;
  /** The worklet's voice that sounds, and whose turn is next. */
  private voice: (typeof TOUCH_VOICES)[number] | null = null;
  private turn = 0;
  /** The background service was asked for the tone that sounds. */
  private inService = false;

  /** For tests: play through [player], as on a phone, or through the worklet with null. */
  useNative(player: TouchTonePlayerPlugin | null): void {
    this.native = player;
  }

  /**
   * Sounds [frequency], over the ison that [under] plays. Returns in how many ms it is heard, as far as its player says:
   * 0 from the native player, which answers at once.
   */
  start(frequency: number, timbre: ToneTimbreName, under: IsonUnder = null): number | Promise<number> {
    if (!isPlayable(frequency)) return 0;
    const token = ++this.session;
    if (under === 'background') return this.startInService(frequency, timbre, token);
    if (this.native && under === null) {
      this.release();
      void this.native.start({ frequency, timbre }).catch(() => undefined);
      return 0;
    }
    void this.engine.ensureStarted().then(
      () => {
        if (token !== this.session) return;
        const voice = TOUCH_VOICES[this.turn];
        this.turn = 1 - this.turn;
        this.engine.startTone(voice, frequency, timbre);
        this.release();
        this.voice = voice;
        // The tone before it may be the native player's: the ison came on in the middle of the απήχημα.
        void this.native?.stop().catch(() => undefined);
      },
      () => undefined,
    );
    return this.engine.heardInMs();
  }

  /** In the background ison's own stream, or as without an ison if it has just gone silent. */
  private async startInService(frequency: number, timbre: ToneTimbreName, token: number): Promise<number> {
    this.releaseVoice();
    void this.native?.stop().catch(() => undefined);
    this.inService = true;
    const heardInMs = await this.background.tone(frequency);
    if (heardInMs !== null || token !== this.session) return heardInMs ?? 0;
    return this.start(frequency, timbre);
  }

  stop(): void {
    this.session++;
    this.release();
    void this.native?.stop().catch(() => undefined);
  }

  /** The worklet's tone, or the background service's, fades out if one sounds. */
  private release(): void {
    this.releaseVoice();
    if (this.inService) this.background.endTone();
    this.inService = false;
  }

  private releaseVoice(): void {
    if (this.voice) this.engine.stopTone(this.voice);
    this.voice = null;
  }

  /** The page has left: nothing sounds, and the native stream closes. */
  close(): void {
    this.stop();
    if (this.native) void this.native.close().catch(() => undefined);
  }
}
