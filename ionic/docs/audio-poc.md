# Audio proof of concept (gate subtask 02)

ClickUp: [02 · ΠΥΛΗ: proof of concept ήχου σε WebView](https://app.clickup.com/t/1amndjntq96), parent `1amndjntq93`.
If this gate fails, the stack decision reopens before more code is written.

## What is built

| Part | Where | What it is |
| --- | --- | --- |
| Tuning, tone, fade | `src/app/audio/tuning.ts`, `tone-voice.ts` | Ports of the native `ByzantineTuning`, `ToneTimbre`/`ToneVoice`/`ToneFadeOut` (`f = 220·2^(m/72)`, 12 ms attack, 50 ms glide, 5×8 ms fade). |
| Metronome timing | `src/app/audio/metronome-schedule.ts` | Port of `MetronomeSchedule`: absolute beat times, now on `AudioContext.currentTime`. |
| YIN | `src/app/audio/yin.ts` | Port of `YinPitchDetector` (threshold 0.15, 70–1200 Hz). |
| Worklets | `worklets/tone-processor.ts`, `worklets/pitch-processor.ts` | Synthesis and microphone reading on the audio thread: onsets timed to the sample, and a window per hop that the app runs YIN on in the main thread (YIN would not fit in one render quantum). Bundled by `scripts/build-worklets.mjs` into `src/assets/worklets` (generated, ignored). |
| PoC page | `src/app/pages/audio-poc/` | `/poc/audio`, one card per gate point; results persist and export as JSON. Debug builds only: production swaps `poc.routes.ts` for an empty `poc.routes.prod.ts`. |
| Native ison | `android/.../IsonPlayerPlugin.java`, `IsonService.java`, `IsonTone.java`; `ios/App/App/IsonPlayerPlugin.swift`, `IsonTone.swift`, `MainViewController.swift` | The `IsonPlayer` plugin (`src/app/audio/native/ison-player.ts`): Android foreground service (mediaPlayback) with `AudioTrack`, iOS `AVAudioEngine` with `UIBackgroundModes: audio` and session category playback. Reports interruptions to the page. |

The unit tests repeat the native tests' cases (`ToneVoiceTest`, `ToneFadeOutTest`, `MetronomeScheduleTest`, `YinPitchDetectorTest`).

## Running it on a device

```bash
npm run build:poc
npm run android:open
npm run ios:open
```

`build:poc` builds the development configuration (the one with the PoC page) and syncs both platforms. On iOS,
pick your personal team in Xcode's Signing tab for the run only; the team id is never committed.
Open the app, tap «PoC ήχου», measure each card, then «Εξαγωγή JSON» and paste the rows below.

## Method per point

1. **Tones.** Touch → sound is estimated from the pointer event to the first rendered quantum, mapped through
   `getOutputTimestamp()`. The loopback button plays Νη, Δι and Νη' and reads them back through the microphone:
   error in μόρια, and output + input latency from the first onset. Clicks are judged by ear per timbre.
2. **Ison + touch tones.** Both are voices of the same worklet; judged by ear.
3. **Metronome.** Look-ahead scheduling (25 ms timer, 100 ms window) at 110 bpm for 60 s: queue lead per beat,
   late beats, visual pulse delay; with the microphone, heard drift first → last and jitter.
4. **Microphone + YIN.** Loopback accuracy on three reference pitches, and a side-by-side check against the native
   «Καθρέφτης κλίμακας».
5. **Background.** WebView ison: audio clock time against wall time while the screen is off. Native ison: by ear
   with the screen off (Android: `dumpsys audio` shows the track `started`).
6. **Interruptions.** The event log records AudioContext state, `devicechange`, visibility and the plugin's native
   events (focus, becoming noisy, devices, iOS interruptions and route changes); each case is judged.

## Results

Fill from the exported JSON of each device. «—» means not measured yet.

| Point | Measure | motorola edge 40 neo | iPhone | Decision |
| --- | --- | --- | --- | --- |
| 1 | Touch → sound (estimated) | — | — | — |
| 1 | Loopback error (μόρια) | — | — | — |
| 1 | Clicks per timbre | — | — | — |
| 2 | Ison uninterrupted under touch tones | — | — | — |
| 3 | Late beats / heard drift in 1 min at 110 bpm | — | — | — |
| 4 | YIN loopback error, match with native | — | — | — |
| 5 | WebView ison with screen off | — | — | — |
| 5 | Native ison with screen off | — | — | — |
| 6 | Call, Bluetooth, device change, silent switch | — | — | — |

### Already checked on the emulator and simulator (not gate numbers)

- Android emulator (Android 15): the page loads, tones and the ison play, the native ison runs as a foreground
  service of type mediaPlayback and its `AudioTrack` stays `started` with the screen dozing; focus and device events
  reach the page.
- iOS simulator (iPhone, iOS 18.7 WebView): the worklets load and play, the native ison starts, the session becomes
  `AVAudioSessionCategoryPlayback`.

## Go / no-go

Owner's decision, written on the parent task: —
