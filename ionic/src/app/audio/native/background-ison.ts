import { type PluginListenerHandle, registerPlugin } from '@capacitor/core';

import type { ToneTimbreName } from '../tone-voice';

/** One φθόγγος the ison can hold: its name and its pitch on the page's ladder. */
export interface BackgroundIsonChoice {
  readonly label: string;
  readonly frequencyHz: number;
}

/** The notification's words, in the language the page shows; `%1$s` is the mode's name or the φθόγγος. */
export interface BackgroundIsonTexts {
  readonly title: string;
  readonly playing: string;
  readonly stopped: string;
  readonly lower: string;
  readonly higher: string;
  readonly stop: string;
  readonly play: string;
  readonly channel: string;
  readonly channelDescription: string;
}

/** What the page asks the background ison to hold: «Ίσον σε…»'s choices by pitch, and the one held. */
export interface BackgroundIsonRequest {
  /** The mode and its scale (`modeScaleKey`); the phone's code only carries it. */
  readonly modeKey: string;
  readonly modeName: string;
  readonly choices: readonly BackgroundIsonChoice[];
  readonly index: number;
  readonly baseIndex: number;
  readonly timbre: ToneTimbreName;
  readonly texts: BackgroundIsonTexts;
}

/** The notification opened the app: the page on [modeKey] (`modeScaleKey`), sounding choice [index] again when [play]. */
export interface BackgroundIsonOpen {
  readonly modeKey: string;
  readonly index: number;
  readonly play: boolean;
}

/**
 * «Συνέχισε στο παρασκήνιο» (ClickUp 1amndjntq9b, PR 6b), ported from the native `IsonPlaybackService`: a
 * foreground service with a media notification on Android (`BackgroundIsonService.kt`), the audio background mode
 * with the lock screen's controls on iOS (`BackgroundIsonPlugin.swift`). `change` reports what sounds after every
 * change, the notification's −/+ and «Στάση» included; `refused`, a service the platform would not let play.
 */
export interface BackgroundIsonPlugin {
  play(request: BackgroundIsonRequest): Promise<{ started: boolean }>;
  stop(): Promise<void>;
  forget(): Promise<void>;
  /**
   * A tone of the απήχημα over the sounding ison, from the ison's own player and in step with it, so that the two never
   * cancel each other (ClickUp 1amndjnxxwj): in how many ms it is heard, or null when no ison sounds.
   */
  tone(options: { frequency: number }): Promise<{ heardInMs: number | null }>;
  /** That tone fades out; the ison plays on. */
  endTone(): Promise<void>;
  current(): Promise<{ playing: BackgroundIsonRequest | null }>;
  askNotifications(): Promise<{ granted: boolean }>;
  addListener(
    event: 'change',
    listener: (event: { playing: BackgroundIsonRequest | null }) => void,
  ): Promise<PluginListenerHandle>;
  addListener(event: 'refused', listener: () => void): Promise<PluginListenerHandle>;
  addListener(event: 'open', listener: (event: BackgroundIsonOpen) => void): Promise<PluginListenerHandle>;
}

export const BackgroundIsonNative = registerPlugin<BackgroundIsonPlugin>('BackgroundIson');
