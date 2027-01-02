# Equivalence states: native v1.19.3 vs Ionic (ClickUp 1amndjntq9h)

Subtask 12 of the migration (parent 1amndjntq93) checks that the Ionic app shows what the native app shows, screen
by screen. This file is the list of states to capture. It was read from the Kotlin/Compose code of the native app
(the reference) and then matched against the Ionic code. Neither app was run to build it.

The native app was removed in January 2027 (ClickUp 1amndjntq9k). Its files named below are in the tag
`archive/native-kotlin-v1`, and a new native capture needs a build from it. The line numbers are those of the day each row
was written.

## Coverage (owner decision, 2026-12-15)

- Every state below is captured once in **Greek, light theme, normal font size**, native and Ionic on the same phone
  with the same data, side by side.
- English, dark theme, high contrast and the large font sizes are checked on a **sample** of screens, not on every
  state.
- On the iPhone only the Ionic app runs; its captures are compared with the Android pair.
- Screenshots show only app screens (brain rule for anything that leaves the Mac).
- Done when every state has a pair of captures and every difference has an owner decision. A state that has only
  one side (unreachable in native, such as `A-MTHEORY-01`, or Ionic-only, listed in each part's Notes) needs an
  owner decision instead of a pair.

## How to read the tables

| Column | Meaning |
|---|---|
| ID | `<part>-<screen>-<nn>`, stable; refer to it in reviews and decisions |
| State | What is visible |
| How to reach it | Steps and data that put both apps in that state |
| Native evidence | `file:line`; paths are relative to `app/src/main/java/com/johnchourp/learnbyzantinemusic/` unless they start with `app/`; `:n` alone means the same file |
| Ionic | `yes <file:line>`: the same state exists (lines as of master 333e74b, or of the fix a row names); `no`: missing; `differs: …`: exists but behaves or looks different. A bare file name is unique under `ionic/`; a path with a folder is relative to `ionic/src/app/` unless it starts with `ionic/`; `:n` alone means the same file |
| Device | `any`: emulator, simulator or browser can show it; `phone`: needs a real device (microphone, audio, notifications, folder picker, pedal, screen reader) |

The `Ionic` column comes from reading code. A `yes` still needs its capture pair: it says the branch exists, not that
it looks the same.

## Summary (master 333e74b)

| Part | Sections | States | `no` | `differs` | `phone` |
|---|---|---|---|---|---|
| A: home, lessons, modes, settings | 13 | 126 | 1 | 0 | 30 |
| B: practice and trainers | 6 | 91 | 0 | 0 | 43 |
| C: calendar, hymns, notes, lectern | 7 | 118 | 0 | 1 | 29 |
| D: recordings | 3 | 94 | 0 | 2 | 50 |
| **Total** | 29 | 429 | 1 | 3 | 152 |

### Known gaps found while building the list

- **Recordings (part D)** holds 2 of the 4 `no`/`differs` rows: `D-REC-10` (deliberate) and `D-MGR-02` (Ionic
  only). `D-REC-12` became `yes` by the owner's choice «as native» (2026-12-17).
- `A-MTHEORY-01`: native `ModeTheoryActivity` has no caller in the app (`exported=false`), so no user can reach it;
  Ionic has no page for it. Nothing to capture.
- `C-HYMN-07`: opened without a mode and hymn code, native closes at once; Ionic stays and shows «hymn missing».
  Only reachable by a broken link.
- `C-NOTE-23`: reopening Notes while the last exit save still runs shows the saving bar until it ends, in both apps
  since the owner's choice «as native» (2026-12-17).
- `B-MELODY-45` became `yes` with TalkBack on the phone (2026-12-19), `A-MODES-14` on the phone, and `B-HIST-08` by the owner's choice «as native» (2026-12-17).
- Ionic-only states with no native counterpart (blank screen until saved data loads on three practice pages, Notes
  and Lectern error banners) are listed in each part's Notes; they need no capture pair, only a look.
- Recordings and Recordings Manager have no Playwright spec of their own: `csp.spec.ts` only opens them. Recording
  Analysis has one for its progress bar only (`recording-analysis.spec.ts`). Hymn (`anastasimatarion.spec.ts`),
  Reading text (`calendar.spec.ts`) and Settings (`learning-data.spec.ts`) have specs.

### Sample for the other axes

English, dark, high contrast and font sizes are captured on the default state (`-01`) of: Home, Phthongs names (`A-PHN-01`), 8 Modes,
Melody Trainer, Calendar, Hymn, Notes, Lectern Reader, Recordings, Settings. A screen that shows a problem there
gets its other states in that axis too.

## Home (MainActivity) → `/`
Native sources: `app/src/main/java/com/johnchourp/learnbyzantinemusic/MainActivity.kt`, `app/src/main/java/com/johnchourp/learnbyzantinemusic/home/HomeScreen.kt`, `home/HomeComponents.kt`, `home/WeeklyToneCard.kt`, `home/DailyPracticeCard.kt`, `home/LearningPathCard.kt`, `home/HomeModels.kt` · Ionic sources: `ionic/src/app/pages/home/home.page.html`, `ionic/src/app/pages/home/home.page.ts`, `ionic/src/app/pages/home/home-cards.ts`, `ionic/src/app/i18n/language-flow.ts`

| ID | State | How to reach it | Native evidence | Ionic | Device |
|---|---|---|---|---|---|
| A-HOME-01 | First launch: language picker dialog (Ελληνικά / English), cannot be cancelled | Clear app data, launch | `MainActivity.kt:373` | yes `language-flow.ts:82` | any |
| A-HOME-02 | First launch: confirm dialog in the target language; Cancel goes back to the picker | In A-HOME-01 tap English (or Ελληνικά) | `MainActivity.kt:410` | yes `language-flow.ts:95` | any |
| A-HOME-03 | First launch: system Back pressed while the picker shows (stays) | In A-HOME-01 press Back | `MainActivity.kt:376` | yes `language-flow.ts:78` | phone |
| A-HOME-04 | Default after onboarding: hero, search row, tone card, daily card, path card "Start", 6 sections, footer | Confirm a language, no lessons opened | `home/HomeScreen.kt:51` | yes `home.page.html:2` | any |
| A-HOME-05 | Tone card, ordinary week: "This week: Tone X", both buttons | Device date on an ordinary weekday before 12:00 (e.g. 2027-01-13 10:00) | `home/WeeklyToneCard.kt:47`, `home/HomeModels.kt:92` | yes `home.page.html:22` | any |
| A-HOME-06 | Tone card with "from vespers" second line | Saturday after 12:00 of an ordinary week (e.g. 2027-01-16 13:00) | `home/WeeklyToneCard.kt:72` | yes `home.page.html:26` | any |
| A-HOME-07 | Tone card, Bright Week day tone | Date in Bright Week (e.g. 2027-05-04 10:00) | `home/HomeModels.kt:93` | yes `home-cards.ts:62` | any |
| A-HOME-08 | Tone card, Holy Week: no tone, no "Open in 8 Modes" button | Date in Holy Week before 12:00 (e.g. 2027-04-26 10:00) | `home/HomeModels.kt:94`, `home/WeeklyToneCard.kt:88` | yes `home.page.html:32` | any |
| A-HOME-09 | Tone card, week of Pentecost: no tone, no 8 Modes button | Date in Pentecost week before 12:00 (e.g. 2027-06-22 10:00) | `home/HomeModels.kt:95` | yes `home.page.html:32` | any |
| A-HOME-10 | Tone card, narrow screen / largest font: action buttons wrap to two rows | Settings font at max, or a narrow phone | `home/WeeklyToneCard.kt:83` | yes `home.page.html:31` | any |
| A-HOME-11 | Daily practice card, no streak: no status line | Fresh install | `home/DailyPracticeCard.kt:43` | yes `home-cards.ts:73` | any |
| A-HOME-12 | Daily practice card, streak running, not yet today ("pending") | Complete a daily session yesterday, open today | `home/DailyPracticeCard.kt:42` | yes `home-cards.ts:72` | any |
| A-HOME-13 | Daily practice card, done today | Complete a daily session today, return to home | `home/DailyPracticeCard.kt:41` | yes `home-cards.ts:71` | any |
| A-HOME-14 | Path card, nothing done: "Step 1/9", button "Start", empty bar | Fresh install | `home/LearningPathCard.kt:107` | yes `home.page.html:111` | any |
| A-HOME-15 | Path card, some done: "Continue", partial bar; step label differs from count when jumped ahead | Open tile "Ascents" only (step 3 done, next step 1) | `home/LearningPathCard.kt:50`, `MainActivity.kt:198` | yes `home.page.html:84` | any |
| A-HOME-16 | Path card hidden: all 9 steps done | Open all 9 lesson tiles once (or import progress) | `MainActivity.kt:193` | yes `home-cards.ts:29` | any |
| A-HOME-17 | Path card advanced after back from a lesson (onResume) | Tap "Start", press Back | `MainActivity.kt:139` | yes `home.page.ts:80` | any |
| A-HOME-18 | Quantity-characters info card expanded (default) | Scroll to "Quantity characters" section | `home/HomeComponents.kt:299` | yes `home.page.ts:52` | any |
| A-HOME-19 | Quantity-characters info card collapsed | Tap the info card header | `home/HomeComponents.kt:340` | yes `home.page.html:145` | any |
| A-HOME-20 | Tile pressed (scale-down feedback) | Long-press any tile | `home/HomeComponents.kt:238` | yes `ionic/src/theme/home-parts.scss:155-165` (`.ion-activated`: scale 0.96 and the 6 dp shadow, since c426562); seen pressed on the phone beside native, 2026-12-17 | any |
| A-HOME-21 | Theory search dialog opened from home (see SRCH) | Tap the search row | `MainActivity.kt:123` | yes `home.page.html:11` | any |
| A-HOME-22 | Footer "powered by ... vX" | Scroll to the bottom | `home/HomeComponents.kt:394` | yes `home.page.html:173` | any |
| A-HOME-23 | Each tile opens its screen (17 tiles in 6 sections) | Tap each tile | `MainActivity.kt:206` | yes `home.page.html:157` | any |

## Theory search / pages menu (dialog) → overlay (modal, no route)
Native sources: `app/src/main/java/com/johnchourp/learnbyzantinemusic/modes/EightModesNavigation.kt`, `modes/TheorySearch.kt`, `search/SearchNormalizer.kt` · Ionic sources: `ionic/src/app/modes/theory-navigation.ts`, `ionic/src/app/modes/pages-menu.html`, `ionic/src/app/modes/pages-menu.ts`

| ID | State | How to reach it | Native evidence | Ionic | Device |
|---|---|---|---|---|---|
| A-SRCH-01 | Open from home: all rows, "8 Modes" home row marked selected | Home → search row | `modes/EightModesNavigation.kt:236` | yes `pages-menu.html:25` | any |
| A-SRCH-02 | Open from a theory page: that page's row marked selected | Theory page → menu button | `modes/EightModesNavigation.kt:236` | yes `pages-menu.html:20` | any |
| A-SRCH-03 | Starred pages listed first | Star "Trochos", reopen menu | `modes/EightModesNavigation.kt:132` | yes `theory-navigation.ts:54` | any |
| A-SRCH-04 | Field focused on open, keyboard state | Open the menu, observe keyboard | `modes/EightModesNavigation.kt:273` | yes `theory-navigation.ts:72-79`: focused, keyboard down, as native (`requestFocus` opens no keyboard either); seen on the phone, both with `mInputShown=false`, 2026-12-17 | phone |
| A-SRCH-05 | Keyboard open while typing | Tap the field | `modes/EightModesNavigation.kt:187` | yes `pages-menu.html:4` | phone |
| A-SRCH-06 | Filtered results (accent/case-insensitive) | Type "τροχος" | `modes/EightModesNavigation.kt:222` | yes `pages-menu.html:15` | any |
| A-SRCH-07 | No results message | Type "zzzz" | `modes/EightModesNavigation.kt:223` | yes `pages-menu.html:29` | any |
| A-SRCH-08 | Long list scrolls inside dialog (82% height) | Small phone / largest font, empty query | `modes/EightModesNavigation.kt:271` | yes `pages-menu.html:14` | any |
| A-SRCH-09 | Tap result → theory page with term highlighted | Type "τροχ", tap "Trochos" | `modes/EightModesNavigation.kt:250` | yes `theory-navigation.ts:97` | any |
| A-SRCH-10 | Tap "8 Modes" row from home → opens 8 Modes | From home, tap first row | `modes/EightModesNavigation.kt:337` | yes `theory-navigation.ts:92` | any |
| A-SRCH-11 | Tap "8 Modes" row inside 8 Modes, or own row on a topic → dialog closes, no navigation | 8 Modes → menu → first row | `modes/EightModesNavigation.kt:337`, `:342` | yes `theory-navigation.ts:95` | any |
| A-SRCH-12 | Dismissed by outside tap / Back | Tap outside the dialog | `modes/EightModesNavigation.kt:160` | yes `theory-navigation.ts:88` | any |

## Theory topic (TheoryTopicActivity) → `/theory/:key`
Native sources: `app/src/main/java/com/johnchourp/learnbyzantinemusic/modes/TheoryTopicActivity.kt`, `modes/TheoryTopicCatalog.kt`, `modes/TheoryTopicLinks.kt`, `modes/TheoryTopicFavorites.kt` · Ionic sources: `ionic/src/app/pages/theory-topic/theory-topic.page.html`, `ionic/src/app/pages/theory-topic/theory-topic.page.ts`

| ID | State | How to reach it | Native evidence | Ionic | Device |
|---|---|---|---|---|---|
| A-TOPIC-01 | Page with body card (cross-links shown) | Menu → "Octave/diapason" | `modes/TheoryTopicActivity.kt:130` | yes `theory-topic.page.html:38` | any |
| A-TOPIC-03 | Search term highlighted in title and body | Search "τροχ" → "Pentachord or trochos" | `modes/TheoryTopicActivity.kt:90` | yes `theory-topic.page.html:63` | any |
| A-TOPIC-04 | Breadcrumb grows when following a cross-link | Octave page → tap a linked term | `modes/TheoryTopicActivity.kt:123`, `modes/TheoryTopicLinks.kt:141` | yes `theory-topic.page.html:42` | any |
| A-TOPIC-05 | Star off (☆) | Open an unstarred page | `modes/TheoryTopicActivity.kt:112` | yes `theory-topic.page.html:25` | any |
| A-TOPIC-06 | Star on (★) after tap | Tap the star | `modes/TheoryTopicActivity.kt:71` | yes `theory-topic.page.html:23` | any |
| A-TOPIC-07 | Unknown key falls back to first topic | Ionic: `/theory/xyz`; native: intent with bad key | `modes/TheoryTopicCatalog.kt:58` | yes `theory-topic.page.ts:56` | any |
| A-TOPIC-08 | Pages menu opened on this page | Tap menu button | `modes/TheoryTopicActivity.kt:73` | yes `theory-topic.page.html:9` | any |
| A-TOPIC-09 | Each topic opens (5 topics) | Menu → each row | `modes/TheoryTopicCatalog.kt:23` | yes `app.routes.ts:12` | any |

## 8 Modes (EightModesActivity) → `/lessons/eight-modes`
Native sources: `app/src/main/java/com/johnchourp/learnbyzantinemusic/modes/EightModesActivity.kt`, `modes/ui/EightModesScreen.kt`, `modes/EightModesFirstRun.kt`, `modes/SpeakerIsonHint.kt`, `voice/ui/VoiceRangeDialog.kt` · Ionic sources: `ionic/src/app/pages/eight-modes/eight-modes.page.html`, `eight-modes.page.ts`, `ison-card.component.html`, `ison-selector.component.html`, `apichima-player.component.html`, `tour-panel.component.ts`

| ID | State | How to reach it | Native evidence | Ionic | Device |
|---|---|---|---|---|---|
| A-MODES-01 | First visit: voice-test offer dialog (then the dialog states B-VOICE-01, 02, 04..12) | Clear data, open 8 Modes tile | `modes/ui/EightModesScreen.kt:438` | yes `eight-modes.page.html:318` | any |
| A-MODES-02 | Tour step 1 of 4 (Mode), panel at bottom, card outlined | Dismiss the offer ("Not now") | `modes/ui/EightModesScreen.kt:423`, `:292` | yes `eight-modes.page.html:306` | any |
| A-MODES-03 | Tour last step (Mirror): button "Finish" | Tap Next 3 times | `modes/ui/EightModesScreen.kt:508` | yes `tour-panel.component.ts:25` | any |
| A-MODES-04 | Tour skipped/finished, never shown again | Tap Skip, reopen page | `modes/EightModesActivity.kt:277` | yes `eight-modes.page.ts:786` | any |
| A-MODES-05 | Opened busy (ison shortcut / over background ison): no offer, no tour | Launcher shortcut "Ison" on a fresh install | `modes/EightModesFirstRun.kt:26` | yes `eight-modes.page.ts:784` | phone |
| A-MODES-06 | Default: saved mode, ison off, mirror off | Open after first run | `modes/EightModesActivity.kt:179` | yes `eight-modes.page.html:10` | any |
| A-MODES-07 | Opened one-shot on the tone of the week (not saved) | Home tone card → "Open in 8 Modes" | `modes/EightModesActivity.kt:177` | yes `home.page.ts:124` | any |
| A-MODES-08 | Mode dropdown menu open (8 options, current bold) | Tap mode picker | `modes/ui/EightModesScreen.kt:606` | yes `eight-modes.page.html:54` | any |
| A-MODES-09 | Each mode selected (8): legend chip, diagram, details change | Pick each option | `modes/ui/EightModesScreen.kt:326` | yes `eight-modes.page.html:73` | any |
| A-MODES-10 | Diagram touched: "Now playing X" readout, tone sounds | Press and hold a rung | `modes/ui/EightModesScreen.kt:707` | yes `eight-modes.page.html:106` | phone |
| A-MODES-11 | Ison on: "Ison on X", drone sounds | Toggle ison switch | `modes/ui/EightModesScreen.kt:798` | yes `ison-card.component.html:15` | phone |
| A-MODES-12 | "Ison on…" dropdown open (dominants / others / back to base) | Tap ison selector | `modes/ui/EightModesScreen.kt:894` | yes `ison-selector.component.html:36` | any |
| A-MODES-13 | Ison on a non-base note; "back to base" enabled (disabled while on base) | Choose a dominant in A-MODES-12 | `modes/ui/EightModesScreen.kt:914` | yes `ison-selector.component.html:72` | any |
| A-MODES-14 | "Continue in background" on; Android 13+ notification permission prompt (first time) | Toggle background switch | `modes/EightModesActivity.kt:338` | yes on the phone (2026-12-17): the switch and its hint in the ison card, as native; the web build has none, and no web app ships. The first-time notification prompt was not re-run: the test app already holds the permission | phone |
| A-MODES-15 | Mirror on, mic permission prompt | Toggle "Where am I" first time | `modes/EightModesActivity.kt:374` | yes `eight-modes.page.ts:300` | phone |
| A-MODES-16 | Mirror denied message, switch off | Deny the mic prompt | `modes/ui/EightModesScreen.kt:993` | yes `eight-modes.page.ts:300` | phone |
| A-MODES-17 | Mirror listening, no pitch yet | Grant mic, stay silent | `modes/ui/EightModesScreen.kt:995` | yes `eight-modes.page.ts:303` | phone |
| A-MODES-18 | Mirror on pitch (green) / sharp / flat by N moria | Sing on, above, below a rung | `modes/ui/EightModesScreen.kt:996` | yes `eight-modes.page.html:159` | phone |
| A-MODES-19 | Speaker-ison hint under mirror | Ison on + mirror on, no headphones | `modes/ui/EightModesScreen.kt:1019` | yes `eight-modes.page.html:163` | phone |
| A-MODES-20 | Timbre chip selected (Clean/Soft/Crystal) | Tap each chip | `modes/ui/EightModesScreen.kt:386` | yes `eight-modes.page.html:175` | any |
| A-MODES-21 | Base shift "default" vs "+N moria" | Drag slider right | `modes/ui/EightModesScreen.kt:1070` | yes `eight-modes.page.html:190` | any |
| A-MODES-22 | Global voice-shift note under base shift | Apply a voice-test result (B-VOICE-10) | `modes/ui/EightModesScreen.kt:1137` | yes `eight-modes.page.html:228` | any |
| A-MODES-23 | Apichima playing: Stop button, syllable lit | Details card → Play short | `modes/ui/EightModesScreen.kt:1392` | yes `apichima-player.component.html:9` | phone |
| A-MODES-24 | Apichima buttons disabled (no tones) | Mode whose apichima has no playable steps (if any) | `modes/ui/EightModesScreen.kt:1393` | yes `apichima-player.component.html:9` | any |
| A-MODES-25 | Pages menu opened from hero menu button | Tap hero menu icon | `modes/EightModesActivity.kt:219` | yes `eight-modes.page.html:7` | any |

## Mode theory (ModeTheoryActivity) → none
Native sources: `app/src/main/java/com/johnchourp/learnbyzantinemusic/modes/ModeTheoryActivity.kt`, `modes/ModeTheoryCatalog.kt` · Ionic sources: none

| ID | State | How to reach it | Native evidence | Ionic | Device |
|---|---|---|---|---|---|
| A-MTHEORY-01 | Default page (no caller in app; exported=false) | Not reachable from UI | `modes/ModeTheoryActivity.kt:54` | no | any |

## Phthongs names (PhthongsNames) → `/lessons/phthongs-names`
Native sources: `app/src/main/java/com/johnchourp/learnbyzantinemusic/lessons/PhthongsNames.kt`, `lessons/ui/PhthongsNamesScreen.kt`, `lessons/ui/PhthongStaircase.kt` · Ionic sources: `ionic/src/app/pages/lessons/phthongs-names/phthongs-names.page.html`, `phthongs-names.page.ts`

| ID | State | How to reach it | Native evidence | Ionic | Device |
|---|---|---|---|---|---|
| A-PHN-01 | Default: Νη selected, staircase at bottom, ascending, paused | Open tile | `lessons/ui/PhthongsNamesScreen.kt:83` | yes `phthongs-names.page.html:5` | any |
| A-PHN-02 | Octave chip selected (incl. upper Νη); strip scrolls horizontally | Tap "Δι", then upper "Νη" | `lessons/ui/PhthongsNamesScreen.kt:191` | yes `phthongs-names.page.html:28` | any |
| A-PHN-03 | Staircase playing: Pause icon, marker climbing | Tap Play | `lessons/ui/PhthongStaircase.kt:72` | yes `phthongs-names.page.html:48` | any |
| A-PHN-04 | Staircase descending label | Let it reach the top while playing | `lessons/ui/PhthongStaircase.kt:150` | yes `phthongs-names.page.html:57` | any |
| A-PHN-05 | Tread tapped: playback stops, that step active | Tap "Κε" tread while playing | `lessons/ui/PhthongStaircase.kt:191` | yes `phthongs-names.page.html:69` | any |

## Duotrioquatro (Duotrioquatro) → `/lessons/duotrioquatro`
Native sources: `app/src/main/java/com/johnchourp/learnbyzantinemusic/lessons/Duotrioquatro.kt`, `lessons/ui/DuotrioquatroScreen.kt`, `lessons/ui/BeatPulse.kt`, `lessons/ui/MetronomeBeats.kt` · Ionic sources: `ionic/src/app/pages/lessons/duotrioquatro/duotrioquatro.page.html`, `beat-pulse.component.html`

| ID | State | How to reach it | Native evidence | Ionic | Device |
|---|---|---|---|---|---|
| A-DTQ-01 | Default: Disimos, beat 1/2, paused, saved BPM | Open tile | `lessons/ui/DuotrioquatroScreen.kt:197` | yes `duotrioquatro.page.html:31` | any |
| A-DTQ-02 | Grouping Trisimos / Tetrasimos: cells, diagram, caption change | Tap each chip | `lessons/ui/DuotrioquatroScreen.kt:205` | yes `duotrioquatro.page.html:31` | any |
| A-DTQ-03 | Playing: Pause icon, counter and hand move, clicks, screen kept on | Tap Play | `lessons/ui/BeatPulse.kt:141` | yes `beat-pulse.component.html:7` | phone |
| A-DTQ-04 | Tempo changed (label "N BPM") | Drag tempo slider | `lessons/ui/BeatPulse.kt:158` | yes `beat-pulse.component.html:39` | any |
| A-DTQ-05 | Beat cell tapped: stops, that beat active | Tap cell 2 while playing | `lessons/ui/BeatPulse.kt:178` | yes `beat-pulse.component.html:61` | any |
| A-DTQ-06 | Vibration + Silent options shown (device has vibrator) | Phone with vibrator | `lessons/ui/BeatPulse.kt:192` | yes `beat-pulse.component.html:71` | phone |
| A-DTQ-07 | Vibration/Silent hidden (no vibrator) | Emulator/tablet without vibrator | `lessons/ui/BeatPulse.kt:192` | yes `beat-pulse.component.html:71` | any |
| A-DTQ-08 | Silent disabled while Vibration off | Vibration switch off | `lessons/ui/BeatPulse.kt:203` | yes `beat-pulse.component.html:87` | phone |
| A-DTQ-09 | Vibration on + Silent on while playing (no click, haptics only) | Both on, Play | `lessons/ui/BeatPulse.kt:200` | yes `beat-pulse.component.html:82` | phone |
| A-DTQ-10 | Foot option on | Toggle "Foot" | `lessons/ui/BeatPulse.kt:207` | yes `beat-pulse.component.html:94` | any |
| A-DTQ-11 | Playback stops when app goes to background | Play, press Home, return | `lessons/ui/BeatPulse.kt:112` | yes `beat-pulse.component.ts:91` | phone |

## Ascents / Descents (summary_theory Ascents, Descents) → `/lessons/ascents`, `/lessons/descents`
Native sources: `app/src/main/java/com/johnchourp/learnbyzantinemusic/summary_theory/Ascents.kt`, `summary_theory/Descents.kt`, `summary_theory/ui/AscentsScreen.kt`, `summary_theory/ui/DescentsScreen.kt` · Ionic sources: `ionic/src/app/pages/lessons/intervals/intervals.page.html`, `intervals.page.ts`

| ID | State | How to reach it | Native evidence | Ionic | Device |
|---|---|---|---|---|---|
| A-INT-01 | Default: first character selected, ladder at its level | Open "Ascents" (or "Descents") | `summary_theory/ui/AscentsScreen.kt:154`, `summary_theory/ui/DescentsScreen.kt:148` | yes `intervals.page.html:13` | any |
| A-INT-02 | Character chip selected → ladder animates, caption updates | Tap another chip | `summary_theory/ui/AscentsScreen.kt:171`, `summary_theory/ui/DescentsScreen.kt:165` | yes `intervals.page.html:19` | any |
| A-INT-03 | Ascents caption for 0-voice character ("zero" wording) | Ascents → tap a 0-voice sign (e.g. Ison) | `summary_theory/ui/AscentsScreen.kt:187` | yes `intervals.page.ts:130` | any |
| A-INT-04 | Replay re-runs the ladder | Tap Replay | `summary_theory/ui/AscentsScreen.kt:205`, `summary_theory/ui/DescentsScreen.kt:196` | yes `intervals.page.html:50` | any |
| A-INT-05 | Leaping chip selected → meter animates, forms change | Tap a leap chip | `summary_theory/ui/AscentsScreen.kt:439`, `summary_theory/ui/DescentsScreen.kt:432` | yes `intervals.page.html:96` | any |
| A-INT-06 | Each topic opens (2 pages share this layout) | Home tiles Ascents, Descents | `summary_theory/ui/AscentsScreen.kt:103`, `summary_theory/ui/DescentsScreen.kt:97` | yes `app.routes.ts:29` | any |

## Climbing compositions (ClimbingCompositions) → `/lessons/climbing-compositions`
Native sources: `app/src/main/java/com/johnchourp/learnbyzantinemusic/lessons/ClimbingCompositions.kt`, `lessons/ui/ClimbingCompositionsScreen.kt` · Ionic sources: `ionic/src/app/pages/lessons/climbing/climbing.page.html`, `climbing-row.component.ts`

| ID | State | How to reach it | Native evidence | Ionic | Device |
|---|---|---|---|---|---|
| A-CLMB-01 | Default: rows reveal on appear | Open tile | `lessons/ui/ClimbingCompositionsScreen.kt:290` | yes `climbing-row.component.ts:12` | any |
| A-CLMB-02 | One row tapped → its decomposition replays | Tap a row | `lessons/ui/ClimbingCompositionsScreen.kt:311` | yes `climbing-row.component.ts:27` | any |
| A-CLMB-03 | Gorgo / Digorgo section Replay → all rows and badge replay | Tap Replay under each card | `lessons/ui/ClimbingCompositionsScreen.kt:211`, `:229` | yes `climbing.page.html:73`, `:113` | any |

## Quality characters (Quality) → `/lessons/quality`
Native sources: `app/src/main/java/com/johnchourp/learnbyzantinemusic/summary_theory/Quality.kt`, `summary_theory/ui/QualityScreen.kt`, `summary_theory/ui/QualitySigns.kt` · Ionic sources: `ionic/src/app/pages/lessons/quality/quality.page.html`, `quality-example.component.ts`

| ID | State | How to reach it | Native evidence | Ionic | Device |
|---|---|---|---|---|---|
| A-QUAL-01 | Default: intro, legend, one card per sign | Open tile | `summary_theory/ui/QualityScreen.kt:87` | yes `quality.page.html:9` | any |
| A-QUAL-02 | Sign card with counter-example image | Scroll to a sign with counter image | `summary_theory/ui/QualityScreen.kt:249` | yes `quality.page.html:65` | any |
| A-QUAL-03 | Endofonon card with nasal hint | Scroll to Endofonon | `summary_theory/ui/QualityScreen.kt:253` | yes `quality.page.html:75` | any |
| A-QUAL-04 | Do / Don't pill on an example | Any example with a tone | `summary_theory/ui/QualityScreen.kt:360` | yes `quality-example.component.ts:50` | any |
| A-QUAL-05 | Example tapped → replays (only with parts) | Tap an example row with parts | `summary_theory/ui/QualityScreen.kt:353` | yes `quality-example.component.ts:43` | any |
| A-QUAL-06 | Card Replay shown only when it has parts; tap replays all | Tap Replay on a card | `summary_theory/ui/QualityScreen.kt:258` | yes `quality.page.html:83` | any |

## Time characters (Time) → `/lessons/time`
Native sources: `app/src/main/java/com/johnchourp/learnbyzantinemusic/summary_theory/Time.kt`, `summary_theory/ui/TimeScreen.kt`, `summary_theory/ui/TimeExamplePlayer.kt` · Ionic sources: `ionic/src/app/pages/lessons/time/time.page.html`, `time.page.ts`

| ID | State | How to reach it | Native evidence | Ionic | Device |
|---|---|---|---|---|---|
| A-TIME-01 | Default: all equations, nothing playing | Open tile | `summary_theory/ui/TimeScreen.kt:93` | yes `time.page.html:5` | any |
| A-TIME-02 | Symbol row playing: Stop icon, glyph lit, beat dots | Tap Play on an intro row | `summary_theory/ui/TimeScreen.kt:257`, `:263` | yes `time.page.html:142`, `:163` | phone |
| A-TIME-03 | Equation "Listen" playing: "Stop", dot advances | Tap Listen under an equation | `summary_theory/ui/TimeScreen.kt:509` | yes `time.page.html:85` | phone |
| A-TIME-04 | Equation "Slow" playing (half tempo) | Tap Slow | `summary_theory/ui/TimeScreen.kt:526` | yes `time.page.html:94` | phone |
| A-TIME-05 | Starting another example stops the previous one | Play row A, then row B | `summary_theory/ui/TimeScreen.kt:466` | yes `time.page.ts:174` | phone |
| A-TIME-06 | Playback stops on background | Play, press Home, return | `summary_theory/ui/TimeScreen.kt:99` | yes `time.page.ts:80` | phone |
- Ionic-only (ClickUp 1amndjnwyc8): two more equation cards at the end, «Βαρεία με γοργόν» and «Σταυρός» (the rests of
  half a χρόνος, `logic/music/time-sign.ts`), then the card «Αγωγή» (`logic/music/agogi.ts`). The name of the αγωγή also
  stands under the tempo of the metronome and of the Melody Trainer (`lessons/agogi-line.component.ts`). Under the first
  table, «Πού μπαίνουν» says which characters take the απλή and the κλάσμα (ClickUp 1amndjnwyc9).

## Testimonies (Testimonies) → `/lessons/testimonies`
Native sources: `app/src/main/java/com/johnchourp/learnbyzantinemusic/summary_theory/Testimonies.kt`, `summary_theory/ui/TestimoniesScreen.kt`, `summary_theory/ui/TestimoniesModel.kt` · Ionic sources: `ionic/src/app/pages/lessons/testimonies/testimonies.page.html`, `testimonies.page.ts`

| ID | State | How to reach it | Native evidence | Ionic | Device |
|---|---|---|---|---|---|
| A-TEST-01 | Default: no column selected, detail hidden | Open tile | `summary_theory/ui/TestimoniesScreen.kt:182` | yes `testimonies.page.html:20` | any |
| A-TEST-02 | Column selected → detail card expands with modes | Tap a column | `summary_theory/ui/TestimoniesScreen.kt:208` | yes `testimonies.page.html:61` | any |
| A-TEST-03 | Detail for a martyria with no modes | Tap a column whose modes list is empty | `summary_theory/ui/TestimoniesScreen.kt:319` | yes `testimonies.page.html:55` | any |
| A-TEST-04 | Same column tapped again → collapses | Tap selected column | `summary_theory/ui/TestimoniesScreen.kt:201` | yes `testimonies.page.html:36` | any |
- Ionic-only (ClickUp 1amndjnwyc3): the page has the fifteen testimonies of the 1881 Committee in three rows (Υπάτη, Μέση,
  Νήτη; `logic/theory/testimonies.ts`), where native has one row of eight. Each row opens its own card under it,
  the diatonic Βαρύς stands on the Ζω of the Μέση, and the note at the end says how the three positions differ.
  Under them a card has the testimonies that the Committee prints for the chromatic and the enharmonic genus
  (`logic/theory/genus-testimonies.ts`), and one has the sign at the start of a hymn for each ήχος
  (`logic/theory/opening-testimonies.ts`).

## Settings (SettingsActivity) → `/settings`
Native sources: `app/src/main/java/com/johnchourp/learnbyzantinemusic/SettingsActivity.kt`, `settings/ui/SettingsScreen.kt`, `settings/LearningDataFile.kt`, `voice/ui/VoiceRangeDialog.kt` · Ionic sources: `ionic/src/app/pages/settings/settings.page.html`, `settings.page.ts`, `learning-data-card.component.ts`, `ionic/src/app/voice/voice-range-dialog.component.ts`, `ionic/src/app/i18n/language-flow.ts`

| ID | State | How to reach it | Native evidence | Ionic | Device |
|---|---|---|---|---|---|
| A-SET-01 | Default: font "Applied" chip, theme/language selected, voice "none" | Open Settings tile | `settings/ui/SettingsScreen.kt:185` | yes `settings.page.html:7` | any |
| A-SET-02 | Font slider moved: live preview, "Apply" button replaces chip | Drag font slider | `settings/ui/SettingsScreen.kt:400`, `:462` | yes `settings.page.html:11`, `:56` | any |
| A-SET-03 | Font applied: screen recreated at new size, chip back | Tap Apply | `SettingsActivity.kt:130` | yes `settings.page.ts:165` | any |
| A-SET-04 | Theme Dark / High contrast selected (screen restarts) | Tap each theme row | `settings/ui/SettingsScreen.kt:587` | yes `settings.page.html:85` | any |
| A-SET-05 | Language confirm dialog in target language | Tap "English" while Greek | `settings/ui/SettingsScreen.kt:222` | yes `language-flow.ts:95` | any |
| A-SET-06 | Tap current language: nothing happens | Tap selected language | `SettingsActivity.kt:153` | yes `settings.page.ts:184` | any |
| A-SET-07 | Voice set: "+N moria", Reset enabled (disabled when none) | Apply a voice result (B-VOICE-10) | `settings/ui/SettingsScreen.kt:773`, `:804` | yes `settings.page.html:142`, `:155` | any |
| A-SET-08 | Export: system save picker | Tap Export | `SettingsActivity.kt:66` | yes `learning-data-card.component.ts:78` | phone |
| A-SET-09 | Export toast done / failed | Save a file / pick an unwritable target | `SettingsActivity.kt:206` | yes `learning-data-card.component.ts:82` | phone |
| A-SET-10 | Import: open picker; read failed notice | Tap Import, pick unreadable file | `SettingsActivity.kt:221` | yes `learning-data-card.component.ts:90` | phone |
| A-SET-11 | Import rejected notice (not a file / newer / not importable / bad value) | Pick a random .json | `SettingsActivity.kt:225` | yes `learning-data-card.component.ts:114` | phone |
| A-SET-12 | Import with no changes notice | Re-import the file just exported | `SettingsActivity.kt:228` | yes `learning-data-card.component.ts:115` | phone |
| A-SET-13 | Import confirm with long scrolling list of changes | Import a file from another install | `SettingsActivity.kt:252`, `settings/ui/SettingsScreen.kt:353` | yes `learning-data-card.component.ts:126` | phone |
| A-SET-14 | Import write failed notice ("unfinished") | Storage failure during write (hard to force) | `SettingsActivity.kt:268` | yes `learning-data-card.component.ts:135` | phone |
| A-SET-15 | Reset progress confirm dialog, then toast | Tap "Reset progress", confirm | `SettingsActivity.kt:308`, `:317` | yes `learning-data-card.component.ts:98`, `:104` | any |

A-SET-16..23 are not used: the voice range dialog that Settings opens is listed once, as B-VOICE-01..12.

### Notes, part A
- `ModeTheoryActivity` has no caller and is `exported=false`; it is unreachable and has no Ionic page.
- Ionic 8 Modes renders no body until saved prefs load (`eight-modes.page.html:10`); native has no such state.
- Ionic star on a theory page is disabled briefly while the favourite is read (`theory-topic.page.html:20`); native is not.
- A-MODES-24 and A-SET-14 could not be forced from data I could find; the evidence is code only.
- The Ionic background-ison switch only exists on a native build (`background-ison.ts:28`), so test A-MODES-14 on a device.
- Ionic-only: the page «Πηγή της θεωρίας» (`/theory-source`, ClickUp 1amndjnwycv), with the card in Settings and the line at
  the end of the 17 pages of theory (`lessons/theory-source-line.component.ts`) that open it. The string of that line is
  `mode_theory_source_note`, which natively only the unreachable `ModeTheoryActivity` shows.
- Ionic-only: «Κλίμακα» in the 8 Ήχοι page (ClickUp 1amndjnwyb3, points 8, 55 and 56), under the mode's picker in Πλ. Α΄,
  Πλ. Β΄ and Βαρύς, with the second scale that the 1881 Committee gives each (`logic/modes/second-scales.ts`).
- Ionic-only: «Έκταση» in the details card of the 8 Ήχοι page (ClickUp 1amndjnwybd), after the dominants of each style: how
  high and how low the melody goes, by the 1881 Committee (`mode_theory_range_…`).
- Ionic-only: «Βάση» in the same card (ClickUp 1amndjnwybe), the first field of each style: the φθόγγος that the 1881
  Committee gives it as its base (`mode_theory_base_…`). The native has the field only in the unreachable
  `ModeTheoryActivity`.
- Ionic-only: the theory page «Χρόες: Ζυγός, Κλιτόν, Σπάθη» (`chroai`, ClickUp 1amndjnu39d), after every native page of the menu. The names Ζυγός, Κλιτόν, Σπάθη (Zygos, Kliton, Spathi) link to it when they start with a capital, with or without accents, after every native pattern (`IONIC_ONLY_LINK_PATTERNS`). The χρόες exist only in Ionic, so native has neither; the fixture tests compare the native pages and links and test these apart (`IONIC_ONLY_TOPIC_KEYS`).
- Ionic-only: the theory page «Υφέσεις και διέσεις» (`yfeseis_dieseis`, ClickUp 1amndjnwyba), after «Χρόες» in the pages menu. Under its text, a card with the signs (`logic/modes/accidentals.ts`).
  The last line of the «Έλξεις» of every ήχος opens it, by its title in quotes.
- Ionic-only: «Φθορά» in the 8 Ήχοι page (ClickUp 1amndjnwyan), a card under «Χρόα». The twelve φθορές that the 1881 Committee
  explains go on any φθόγγος of the ladder (`logic/modes/phthorai.ts`): the ladder, the keyboard, the ison and «Πού είμαι»
  follow, and each rung says what it is taken as («Γα ως Νη»). A mode has a φθορά or a χρόα, never both. The choice is kept
  per mode (`eight_modes_phthora_<modeKey>`) and «Επαναφορά» clears it.
- Ionic-only: the theory page «Φθορές» (`phthores`, same task), last in the pages menu, so the menu has 9 rows and A-TOPIC-09
  has 8 topics in Ionic. Under its text, a card with the thirteen signs. The «Φθορές» of every ήχος and the pages «Χρόες» and
  «Μαρτυρίες των φθόγγων» open it, by its title in quotes, and it opens those two.
- Ionic-only: under the text of «Πεντάχορδο ή τροχός» (ClickUp 1amndjnwybb), a card with the διαπασών and the τροχός side by
  side (`logic/modes/systems.ts`) and an «Άκου» for each. Only this page draws or plays the τροχός.
- Ionic-only: the corrections of the lessons to the 1881 Committee of 2026-12-28 (ClickUp 1amndjnwycz). +14 and −5 are drawn as
  in its table, the texts of the ομαλόν, the σύνδεσμος and the compositions follow it, «Μάντεψε τον ήχο» says «Οι 4 πρώτοι»,
  and «Πού είμαι», the Trainer and the analysis say that they do not count the attractions (`attractions_not_counted`).
- Ionic-only: the rest of the table of § 19 of the 1881 Committee (ClickUp 1amndjnwyc2, 2026-12-28). +15 in «Ανιόντες», −13 to
  −15 and the card «Συνεχείς καταβάσεις» in «Κατιόντες», and two cards in «Συνθέσεις ανάβασης»: a leap and then κεντήματα, and
  an ίσον or a fall over the ολίγον or the πεταστή (`LEAP_COMPOSITIONS`, `CARRIED_COMPOSITIONS`, `STEPWISE_DESCENTS`).
- Ionic-only: the picked testimony keeps the light theme's container under it in every theme, where the native page takes the
  theme's own and the red ink is lost on the dark ones. And where large letters leave a row of the lessons no room, it goes on
  under itself: the «Άκου» of «Χαρακτήρες Χρόνου», the card of a testimony, «Τετράσημος» (ClickUp 1amndjnwyc3, 2026-12-28).

## Melody Trainer → `/melody-trainer`
Native sources: `app/src/main/java/com/johnchourp/learnbyzantinemusic/trainer/MelodyTrainerActivity.kt`, `trainer/ui/MelodyTrainerScreen.kt`, `trainer/ui/MelodyTrainerUiState.kt`, `trainer/ui/SingAlongCard.kt`, `trainer/ui/WaitModeCard.kt`, `trainer/ui/TrainerExercisesCard.kt`, `trainer/ui/TrainerScaleCard.kt` · Ionic sources: `ionic/src/app/pages/melody-trainer/melody-trainer.page.html`, `melody-trainer.page.ts`, `trainer-*.component.html`, `ionic/src/app/trainer/trainer-mic.ts`

| ID | State | How to reach it | Native evidence | Ionic | Device |
|---|---|---|---|---|---|
| B-MELODY-01 | Default, first open (empty line, Play/Stop/Clear/Save disabled) | Fresh install → Home → Melody Trainer | `trainer/ui/MelodyTrainerScreen.kt:564`, `trainer/MelodyTrainerActivity.kt:1108` | yes `pages/melody-trainer/trainer-sequence-card.component.html:13` | any |
| B-MELODY-02 | Line with notes (rows, total χρόνοι chip) | Tap Νη, Πα, Βου | `trainer/ui/MelodyTrainerScreen.kt:548` | yes `trainer-sequence-card.component.html:18` | any |
| B-MELODY-03 | Note limit reached: add buttons disabled + limit text | Add 100 notes (or open a 100-note exercise) | `trainer/ui/MelodyTrainerScreen.kt:404`, `:409` | yes `melody-trainer.page.html:44` | any |
| B-MELODY-04 | Octave stepper at min / max (one arrow disabled) | Tap octave ↓ until −1; then ↑ until +1 | `trainer/ui/MelodyTrainerScreen.kt:492`, `:506` | yes `melody-trainer.page.html:53` | any |
| B-MELODY-05 | First note: γοργόν chip and duration ± disabled by rules | Line with one note | `trainer/ui/MelodyTrainerScreen.kt:739`, `:761` | yes `trainer-sequence-card.component.html:84` | any |
| B-MELODY-06 | Note with γοργόν selected (purple chip, changed beats) | 2 notes → tap γοργόν on note 2 | `trainer/ui/MelodyTrainerScreen.kt:769` | yes `trainer-sequence-card.component.html:113` | any |
| B-MELODY-07 | Syllable dialog, empty (Save + Cancel), keyboard open | Tap the syllable icon on a note | `trainer/ui/SingAlongCard.kt:232` | yes `trainer-syllable-dialog.component.html:10` | any |
| B-MELODY-08 | Syllable dialog with existing syllable («Αφαίρεση» shown) | Save syllable «Κυ» on note 1 → reopen it | `trainer/ui/SingAlongCard.kt:256` | yes `trainer-syllable-dialog.component.html:31` | any |
| B-MELODY-09 | Syllable at max length (12 chars, input stops) | Type 15 characters in the syllable field | `trainer/ui/SingAlongCard.kt:239` | yes `trainer-syllable-dialog.component.html:19` | any |
| B-MELODY-10 | Note row with syllable (detail line shows the other label) | After B-MELODY-08 save | `trainer/ui/MelodyTrainerScreen.kt:693` | yes `trainer-sequence-card.component.html:48` | any |
| B-MELODY-11 | Playback running: amber active row, «Τώρα: X» chip, edits/tempo/scale disabled, only Stop enabled | 3 notes → Play | `trainer/ui/MelodyTrainerScreen.kt:553`, `trainer/MelodyTrainerActivity.kt:1087` | yes `trainer-sequence-card.component.html:6` | phone |
| B-MELODY-12 | Exercises: empty list hint | Fresh install, scroll to «Οι ασκήσεις μου» | `trainer/ui/TrainerExercisesCard.kt:84` | yes `trainer-exercises-card.component.html:19` | any |
| B-MELODY-13 | Save-as dialog (name field, keyboard open) | Line with notes → «Αποθήκευση ως…» | `trainer/ui/TrainerExercisesCard.kt:105`, `:200` | yes `trainer-exercises-card.component.html:83` | any |
| B-MELODY-14 | Save-as error: blank name | Save-as → leave empty → Save | `trainer/ui/TrainerExercisesCard.kt:238` | yes `trainer-exercises-card.component.html:98` | any |
| B-MELODY-15 | Save-as error: name taken | Save «A» → Save-as again with «A» | `trainer/ui/TrainerExercisesCard.kt:241` | yes `trainer-exercises-card.component.html:98` | any |
| B-MELODY-16 | Save-as error: list full (50) | Save 50 exercises → try a 51st | `trainer/ui/TrainerExercisesCard.kt:242` | yes `trainer-exercises-card.component.html:98` | any |
| B-MELODY-17 | Exercise list with rows (name, notes · scale · bpm, 3 icons) | After B-MELODY-15 first save | `trainer/ui/TrainerExercisesCard.kt:161` | yes `trainer-exercises-card.component.html:26` | any |
| B-MELODY-18 | Long exercise name (40 chars) in row and dialog | Save with a 40+ char name | `trainer/ui/TrainerExercisesCard.kt:206` | yes `trainer-exercises-card.component.html:93` | any |
| B-MELODY-19 | Rename dialog prefilled | Row → rename icon | `trainer/ui/TrainerExercisesCard.kt:113` | yes `trainer-exercises-card.component.html:83` | any |
| B-MELODY-20 | Confirm-open dialog (only when line not empty) | Line with notes → row open icon | `trainer/ui/TrainerExercisesCard.kt:121`, `trainer/MelodyTrainerActivity.kt:427` | yes `trainer-exercises-card.component.html:105` | any |
| B-MELODY-21 | Confirm-delete dialog | Row → delete icon | `trainer/ui/TrainerExercisesCard.kt:127` | yes `trainer-exercises-card.component.html:105` | any |
| B-MELODY-22 | Exercises written by newer app version (notice, Save disabled) | Seed `trainer_exercises` with a higher format version | `trainer/ui/TrainerExercisesCard.kt:65` | yes `trainer-exercises-card.component.html:2` | any |
| B-MELODY-23 | Scale «Διατονικός»: base-shift controls disabled + fixed-Νη note | Default scale | `trainer/ui/TrainerScaleCard.kt:79` | yes `trainer-scale-card.component.html:52` | any |
| B-MELODY-24 | Scale dropdown menu open | Tap the scale picker | `trainer/ui/TrainerScaleCard.kt:145` | yes `trainer-scale-card.component.html:25` | any |
| B-MELODY-25 | Ήχος chosen, base shift ≠ 0 (value, reset enabled) | Pick Πλ. Α΄ → slide shift to +6 | `trainer/ui/TrainerScaleCard.kt:191`, `:220` | yes `trainer-scale-card.component.html:64` | any |
| B-MELODY-26 | Global voice shift note shown | Settings → «Βρες τη φωνή σου» → apply a non-zero shift → back to Trainer | `trainer/ui/TrainerScaleCard.kt:92`, `trainer/MelodyTrainerActivity.kt:259` | yes `trainer-scale-card.component.html:93` | phone |
| B-MELODY-27 | «Ψάλλε μαζί» start disabled (empty line) | Empty line | `trainer/ui/SingAlongCard.kt:82` | yes `trainer-sing-along-card.component.html:9` | any |
| B-MELODY-28 | «Ψάλλε μαζί» running: Stop label, lit note, round N + guide %, rest disabled | 3 notes → «Ψάλλε μαζί» start | `trainer/ui/SingAlongCard.kt:108`, `:121` | yes `trainer-sing-along-card.component.html:22` | phone |
| B-MELODY-29 | «Ψάλλε μαζί» silent round («χωρίς οδηγό») | Let it loop until guide reaches 0 % | `trainer/ui/SingAlongCard.kt:124` | yes `trainer-sing-along-card.component.html:28` | phone |
| B-MELODY-30 | Line = syllables with no syllables (how-to hint) | Select «Συλλαβές» chip with no syllables typed | `trainer/ui/SingAlongCard.kt:151` | yes `trainer-sing-along-card.component.html:63` | any |
| B-MELODY-31 | Line = syllables with syllables (rows/now chip show syllables) | B-MELODY-08 → select «Συλλαβές» | `trainer/MelodyTrainerActivity.kt:1082` | yes `trainer-sing-along-card.component.html:54` | any |
| B-MELODY-32 | Wait mode: needs notes status | Empty line → «Παραλλαγή με αναμονή» start (button disabled; status if forced) | `trainer/MelodyTrainerActivity.kt:643` | yes `melody-trainer.page.ts:901` | any |
| B-MELODY-33 | Mic permission prompt (first mic use) | Fresh install, notes → start wait / voice / rhythm / combo | `trainer/MelodyTrainerActivity.kt:617` | yes `trainer/trainer-mic.ts` | phone |
| B-MELODY-34 | Mic denied: «χρειάζεται άδεια μικροφώνου» status (wait card and each practice card) | Deny the prompt from B-MELODY-33 | `trainer/MelodyTrainerActivity.kt:648`, `:815`, `:921` | yes `melody-trainer.page.ts:921` | phone |
| B-MELODY-35 | Mic unavailable / capture error status | Start a mic mode while another app holds the mic | `trainer/MelodyTrainerActivity.kt:672`, `:853` | yes `melody-trainer.page.ts:909` | phone |
| B-MELODY-36 | Wait mode running: target, guidance (higher/lower/hold/silence), hold bar, voice trace, Skip | Grant mic → start wait mode → sing off/on pitch | `trainer/ui/WaitModeCard.kt:87`, `:102`, `trainer/MelodyTrainerActivity.kt:762` | yes `trainer-wait-card.component.html:19`, `:38` | phone |
| B-MELODY-37 | Wait mode result: stars + summary + next tolerance (next / same / top level; all skipped) | Finish a run; or Skip every note | `trainer/ui/WaitModeCard.kt:133`, `trainer/MelodyTrainerActivity.kt:716` | yes `trainer-wait-card.component.html:70` | phone |
| B-MELODY-38 | Wait ison switch on | Toggle «Ισοκράτημα» in wait card | `trainer/ui/WaitModeCard.kt:161` | yes `trainer-wait-card.component.html:92` | any |
| B-MELODY-39 | Voice check running: card checked, «Ψάλλε X» status, correct-so-far chip, green rows; other modes disabled | Notes → voice check switch on → sing | `trainer/ui/MelodyTrainerScreen.kt:995`, `:1022`, `trainer/MelodyTrainerActivity.kt:898` | yes `trainer-practice-section.component.html:21`, `:36` | phone |
| B-MELODY-40 | Voice check done (X/Y result) | Sing all notes through | `trainer/MelodyTrainerActivity.kt:875` | yes `melody-trainer.page.ts:801` | phone |
| B-MELODY-41 | Rhythm / combo countdown 5…1 then «Πάμε» | Notes → rhythm (or combo) switch on | `trainer/MelodyTrainerActivity.kt:942`, `:947` | yes `melody-trainer.page.ts:814` | phone |
| B-MELODY-42 | Rhythm / combo running (active note status, progress chip) | Sing after «Πάμε» | `trainer/MelodyTrainerActivity.kt:999` | yes `trainer-practice-section.component.html:36` | phone |
| B-MELODY-43 | Rhythm / combo done (X/Y) | Let the melody time run out | `trainer/MelodyTrainerActivity.kt:1029` | yes `melody-trainer.page.ts:857` | phone |
| B-MELODY-44 | Mode stopped by leaving screen (status back to hint, greens kept) | Start any mode → Home button → return | `trainer/MelodyTrainerActivity.kt:1193` | yes `melody-trainer.page.ts:448` | phone |
| B-MELODY-45 | TalkBack: note row state «σωστό» / «τώρα» | Screen reader on, during B-MELODY-39 | `trainer/ui/MelodyTrainerScreen.kt:645` | yes: with TalkBack on the phone during playback (2026-12-19) the row is read whole, «Φθόγγος 1: Πα, 4 χρόνοι, Τώρα» (`trainer-sequence-card.component.html:33-43`); natively a touch lands on the name alone. «Σωστό» is from the code | phone |

## Ear Trainer «Μάντεψε τον ήχο» → `/ear-trainer`
Native sources: `app/src/main/java/com/johnchourp/learnbyzantinemusic/eartrainer/EarTrainerActivity.kt`, `eartrainer/ui/EarTrainerScreen.kt`, `eartrainer/EarTrainerLevel.kt` · Ionic sources: `ionic/src/app/pages/ear-trainer/ear-trainer.page.html`, `ear-trainer.page.ts`, `ionic/src/app/eartrainer/ear-trainer-player.ts`

| ID | State | How to reach it | Native evidence | Ionic | Device |
|---|---|---|---|---|---|
| B-EAR-01 | Default, first open: level «Κύριοι», not heard («Άκου πρώτα»), 4 answers disabled, scores «—» | Fresh install → Home → Μάντεψε τον ήχο | `eartrainer/ui/EarTrainerScreen.kt:161`, `:176`, `:287` | yes `pages/ear-trainer/ear-trainer.page.html:43`, `:55` | any |
| B-EAR-02 | Playing question (Stop icon/label) | Tap «Άκου» | `eartrainer/ui/EarTrainerScreen.kt:154` | yes `ear-trainer.page.html:33` | phone |
| B-EAR-03 | Heard, answers enabled, hint gone | Let the phrase finish | `eartrainer/EarTrainerActivity.kt:118`, `eartrainer/ui/EarTrainerScreen.kt:176` | yes `ear-trainer.page.html:55` | phone |
| B-EAR-04 | Right answer: green button, «Σωστά» card with facts of one ήχος | Answer correctly | `eartrainer/ui/EarTrainerScreen.kt:203`, `:236` | yes `ear-trainer.page.html:53`, `:71` | phone |
| B-EAR-05 | Wrong answer: red chosen + green right, card with both ήχοι facts | Answer wrongly | `eartrainer/ui/EarTrainerScreen.kt:207`, `:238`, `:243` | yes `ear-trainer.page.html:54`, `:76` | phone |
| B-EAR-06 | Playing one ήχος from answer card («Στάση» on that facts block) | After B-EAR-05 tap «Άκου: <ήχος>» | `eartrainer/ui/EarTrainerScreen.kt:274` | yes `ear-trainer.page.html:111` | phone |
| B-EAR-07 | Next question (auto-plays, answer card gone) | Tap «Επόμενη ερώτηση» | `eartrainer/EarTrainerActivity.kt:157` | yes `ear-trainer.page.html:79` | phone |
| B-EAR-08 | Level «Όλοι» (8 answers in 4 rows, 8 score lines) | Tap level «Όλοι οι ήχοι» | `eartrainer/ui/EarTrainerScreen.kt:119`, `:168` | yes `ear-trainer.page.html:9`, `:47` | any |
| B-EAR-09 | Level «χωρίς ισοκράτημα» (different hint text) | Tap the third level | `eartrainer/ui/EarTrainerScreen.kt:148` | yes `ear-trainer.page.html:30` | any |
| B-EAR-10 | Scores with answers («X/Y σωστά») | Answer a few questions | `eartrainer/ui/EarTrainerScreen.kt:290` | yes `ear-trainer.page.html:92` | any |
| B-EAR-11 | Level change mid-answer resets (new question, not heard, playback stops) | During B-EAR-05 tap another level | `eartrainer/EarTrainerActivity.kt:163` | yes `ear-trainer.page.html:16` | any |

## Daily Practice «Πεντάλεπτο της ημέρας» → `/daily-practice`
Native sources: `app/src/main/java/com/johnchourp/learnbyzantinemusic/practice/DailyPracticeActivity.kt`, `practice/ui/DailyPracticeScreen.kt`, `practice/DailySession.kt` · Ionic sources: `ionic/src/app/pages/daily-practice/daily-practice.page.html`, `daily-practice.page.ts`

| ID | State | How to reach it | Native evidence | Ionic | Device |
|---|---|---|---|---|---|
| B-DAILY-01 | Step 1/4 «Απήχημα» (counter, progress, counts-at-end hint) | Home → Πεντάλεπτο → Ξεκίνα | `practice/ui/DailyPracticeScreen.kt:83`, `:88`, `:132` | yes `pages/daily-practice/daily-practice.page.html:34`, `:49` | any |
| B-DAILY-02 | Step 2 «Φωνή» (2′) | Επόμενο once | `practice/ui/DailyPracticeScreen.kt:138` | yes `daily-practice.page.html:50` | any |
| B-DAILY-03 | Step 3 «Ρυθμός» | Επόμενο twice | `practice/ui/DailyPracticeScreen.kt:144` | yes `daily-practice.page.html:50` | any |
| B-DAILY-04 | Step 4 «Μάθημα» with lesson title, last-step hint | Επόμενο ×3 (path not finished) | `practice/ui/DailyPracticeScreen.kt:149`, `:111` | yes `daily-practice.page.html:83` | any |
| B-DAILY-05 | Path finished: 3 steps only, step 3 is last | Mark all «Από το μηδέν» lessons done → open | `practice/DailySession.kt:89` | yes `daily-practice.page.ts:200` | any |
| B-DAILY-06 | Week with no tone: Α΄ used + «no tone this week» note | Device date in Holy Week or Pentecost week | `practice/DailySession.kt:78`, `practice/ui/DailyPracticeScreen.kt:161` | yes `daily-practice.page.html:55` | any |
| B-DAILY-07 | Result card: streak N days, Close + History | On last step tap Επόμενο or Τέλος | `practice/ui/DailyPracticeScreen.kt:78`, `:176`, `practice/DailyPracticeActivity.kt:103` | yes `daily-practice.page.html:5` | any |
| B-DAILY-08 | Τέλος before last step: page closes, nothing recorded | Step 1 → Τέλος | `practice/DailyPracticeActivity.kt:107` | yes `daily-practice.page.ts:185` | any |
| B-DAILY-09 | Returning from an opened step keeps the same step | Step 2 → open step → Back | `practice/DailyPracticeActivity.kt:59` | yes `daily-practice.page.ts:109` | any |

## Practice History «Ιστορικό εξάσκησης» → `/practice-history`
Native sources: `app/src/main/java/com/johnchourp/learnbyzantinemusic/practice/PracticeHistoryActivity.kt`, `practice/ui/PracticeHistoryScreen.kt` · Ionic sources: `ionic/src/app/pages/practice-history/practice-history.page.html`, `practice-history.page.ts`, `ionic/src/app/practice/practice-reminders.ts`

| ID | State | How to reach it | Native evidence | Ionic | Device |
|---|---|---|---|---|---|
| B-HIST-01 | Empty: streak 0, «not yet today», best 0, 7 thin bars, reminder off | Fresh install → Daily Practice → «Ιστορικό εξάσκησης» | `practice/ui/PracticeHistoryScreen.kt:93`, `:100`, `:197` | yes `pages/practice-history/practice-history.page.html:4` | any |
| B-HIST-02 | Practised today: «done today», today bar filled, week total | Complete one daily session → History | `practice/ui/PracticeHistoryScreen.kt:100`, `:116` | yes `practice-history.page.html:13`, `:40` | any |
| B-HIST-03 | Multi-day streak with best > current | Seed `practice_log` with a 5-day run ending last week + today | `practice/ui/PracticeHistoryScreen.kt:106` | yes `practice-history.page.html:15` | any |
| B-HIST-04 | Reminder on with time label | Toggle reminder switch on (permission granted) | `practice/ui/PracticeHistoryScreen.kt:125`, `:147` | yes `practice-history.page.html:50` | phone |
| B-HIST-05 | Notification permission prompt (Android 13+, once per install) | Fresh install → toggle reminder on | `practice/PracticeHistoryActivity.kt:106` | yes `practice/practice-reminders.ts:204` | phone |
| B-HIST-06 | Notifications blocked: warning + «Ρυθμίσεις» button | Deny prompt (reminder stays on) | `practice/ui/PracticeHistoryScreen.kt:161` | yes `practice-history.page.html:88` | phone |
| B-HIST-07 | System notification settings opened | Tap «Ρυθμίσεις» in B-HIST-06 | `practice/PracticeHistoryActivity.kt:126` | yes `practice-history.page.ts:165` | phone |
| B-HIST-08 | Time picker dialog open (12/24 h per device) | Tap «Αλλαγή ώρας» | `practice/PracticeHistoryActivity.kt:114` | yes, fixed by the owner's choice «as native» (2026-12-17): on Android `PracticeReminderPlugin.pickTime` opens the platform clock dialog in the native theme and the app's language («Άκυρο / OK»), `practice-history.page.ts` `pickTime`; iOS keeps its own time wheel. Seen on the phone | phone |
| B-HIST-09 | Refresh on return (permission granted in settings hides warning) | B-HIST-07 → allow → Back | `practice/PracticeHistoryActivity.kt:71` | yes `practice-history.page.ts:105` | phone |
| B-HIST-10 | TalkBack bar labels («Δευτέρα: N λεπτά») | Screen reader on, swipe bars | `practice/ui/PracticeHistoryScreen.kt:191` | yes `practice-history.page.html:27` | phone |

## Practice reminder notification → (system notification → `/daily-practice`)
Native sources: `app/src/main/java/com/johnchourp/learnbyzantinemusic/practice/PracticeReminderNotification.kt`, `practice/PracticeReminderPolicy.kt`, `notifications/AppNotifications.kt` · Ionic sources: `ionic/src/app/practice/practice-reminders.ts`, `ionic/src/app/practice/native/practice-reminder.ts`

| ID | State | How to reach it | Native evidence | Ionic | Device |
|---|---|---|---|---|---|
| B-NOTIF-01 | Notification, no streak text | Reminder on, time 2 min ahead, streak 0, not practised today | `practice/PracticeReminderNotification.kt:36` | yes `practice/practice-reminders.ts:171` | phone |
| B-NOTIF-02 | Notification with streak N | Same, with a running streak | `practice/PracticeReminderNotification.kt:34` | yes `practice/practice-reminders.ts:170` | phone |
| B-NOTIF-03 | No notification when practised today | Complete session before reminder time | `practice/PracticeReminderPolicy.kt:20` | yes `practice/practice-reminders.ts:162` | phone |
| B-NOTIF-04 | Tap opens Daily Practice with Home below (Back → Home) | Tap B-NOTIF-01 | `practice/PracticeReminderNotification.kt:29` | yes `practice/practice-reminders.ts:185` | phone |
| B-NOTIF-05 | Channel «Υπενθύμιση εξάσκησης» in system settings, silent | Android settings → app notifications | `notifications/AppNotifications.kt:70` | yes `practice/practice-reminders.ts:159` | phone |

## Voice range «Βρες τη φωνή σου» → dialog on `/settings` and `/eight-modes`
Native sources: `app/src/main/java/com/johnchourp/learnbyzantinemusic/voice/ui/VoiceRangeDialog.kt`, `voice/VoiceRangeTest.kt`, `voice/VoiceMicrophone.kt`, `settings/ui/SettingsScreen.kt`, `modes/ui/EightModesScreen.kt` · Ionic sources: `ionic/src/app/voice/voice-range-dialog.component.ts`, `ionic/src/app/pages/settings/settings.page.html`, `ionic/src/app/pages/eight-modes/eight-modes.page.html`

| ID | State | How to reach it | Native evidence | Ionic | Device |
|---|---|---|---|---|---|
| B-VOICE-01 | Intro (Ξεκίνα / Όχι τώρα) | Settings → Φωνή → «Βρες τη φωνή σου» | `voice/ui/VoiceRangeDialog.kt:77`, `:148` | yes `voice/voice-range-dialog.component.ts:53` | any |
| B-VOICE-02 | Intro with «ison will stop» hint | Start background ison in 8 Ήχοι → Settings → open test | `voice/ui/VoiceRangeDialog.kt:79` | yes `voice/voice-range-dialog.component.ts:55` | phone |
| B-VOICE-04 | Mic permission prompt | Fresh install → Ξεκίνα | `voice/VoiceMicrophone.kt:70` | yes `pages/settings/settings.page.ts:208` | phone |
| B-VOICE-05 | Lowest step, waiting (Έτοιμο disabled) | Grant mic, stay silent | `voice/ui/VoiceRangeDialog.kt:87`, `:97`, `:132` | yes `voice/voice-range-dialog.component.ts:88`, `:104` | phone |
| B-VOICE-06 | Lowest step, hearing «N Hz» (Έτοιμο enabled after held note) | Hum a steady low note | `voice/ui/VoiceRangeDialog.kt:96` | yes `voice/voice-range-dialog.component.ts:86` | phone |
| B-VOICE-07 | Mic denied hint in listening step | Deny prompt in B-VOICE-04 | `voice/ui/VoiceRangeDialog.kt:94` | yes `voice/voice-range-dialog.component.ts:84` | phone |
| B-VOICE-08 | Highest step | Έτοιμο after B-VOICE-06 | `voice/ui/VoiceRangeDialog.kt:88` | yes `voice/voice-range-dialog.component.ts:81` | phone |
| B-VOICE-09 | Retry (notes do not form a range) | Sing the same note for lowest and highest | `voice/VoiceRangeTest.kt:59`, `voice/ui/VoiceRangeDialog.kt:120` | yes `voice/voice-range-dialog.component.ts:61` | phone |
| B-VOICE-10 | Result with new shift (Εφαρμογή / Όχι) | Sing a real low and high note | `voice/ui/VoiceRangeDialog.kt:116`, `:138` | yes `voice/voice-range-dialog.component.ts:74` | phone |
| B-VOICE-11 | Result same as current (only «Κλείσιμο») | Apply once, redo test with same range | `voice/ui/VoiceRangeDialog.kt:114`, `:136`, `:152` | yes `voice/voice-range-dialog.component.ts:95` | phone |
| B-VOICE-12 | Dismiss by tapping outside (mic released) | Tap scrim in any step | `voice/ui/VoiceRangeDialog.kt:72` | yes `pages/settings/settings.page.html:172` | any |

B-VOICE-03 is not used: the first-run offer on 8 Modes is `A-MODES-01`.

### Notes, part B
- Native screens have no loading state; Ionic melody-trainer, ear-trainer and practice-history render nothing until async prefs load (`loaded()` / `summary()` gates). Capture this as an Ionic-only blank state.
- B-MELODY-45: Ionic row aria/state wording not traced in detail; verify with a screen reader.
- Exercise name TOO_LONG / NEWER_FORMAT errors look unreachable from the UI (field capped at 40, Save disabled for a newer format).
- Recreation states (rotation keeps the question/step) exist natively; the Ionic equivalent is "page stays alive", not tested here.
- The «Φωνή» card in Settings and the home Daily Practice card belong to the Settings/Home screens and are not listed.

## Weekly Mode Calendar → `/calendar`
Native sources: `app/src/main/java/com/johnchourp/learnbyzantinemusic/calendar/WeeklyModeCalendarActivity.kt`, `calendar/ui/WeeklyModeCalendarScreen.kt`, `calendar/ui/WeeklyModeCalendarUiState.kt`, `calendar/CalendarCelebrationsRepository.kt`, `calendar/LiturgicalToneCycle.kt` · Ionic sources: `ionic/src/app/pages/calendar/calendar.page.html`, `calendar.page.ts`, `calendar-month-card.component.html`, `month-year-picker.component.html`, `ionic/src/app/calendar/calendar-screen.ts`

| ID | State | How to reach it | Native evidence | Ionic | Device |
|---|---|---|---|---|---|
| C-CAL-01 | Default: today selected and ringed, today's week, tone, celebrations, readings | Home → Calendar (device date 2026-12-15) | `calendar/WeeklyModeCalendarActivity.kt:51`, `calendar/ui/WeeklyModeCalendarScreen.kt:498` | yes `calendar-month-card.component.html:84` | any |
| C-CAL-02 | Dataset loading: spinner in the Celebrations and Readings cards, while grid, tone and date are already real (no day dots) | Cold start of the app straight into Calendar (5.6 MB asset parse); capture in the first moment | `calendar/ui/WeeklyModeCalendarScreen.kt:717`, `:860`, `calendar/WeeklyModeCalendarActivity.kt:221` | yes `calendar.page.html:108`, `:132` | any |
| C-CAL-03 | A day other than today selected (filled blue cell, today keeps only its ring) | Tap 2026-12-24 | `calendar/ui/WeeklyModeCalendarScreen.kt:498`, `calendar/WeeklyModeCalendarActivity.kt:120` | yes `calendar-month-card.component.html:85` | any |
| C-CAL-04 | Day dots by type (public holiday, half holiday, religious observance) + legend | Go to January 2026 (1 Jan public holiday, 6 Jan) | `calendar/ui/WeeklyModeCalendarScreen.kt:556`, `:580` | yes `calendar-month-card.component.html:93`, `calendar.page.html:28` | any |
| C-CAL-05 | Previous / next month (slide, selected day clamped to month length) | Select 2026-01-31 → Next month → shows 28 Feb 2026 selected | `calendar/WeeklyModeCalendarActivity.kt:107` | yes `calendar-month-card.component.html:8`, `:32` | any |
| C-CAL-06 | «Σήμερα» jumps back to today | From June 2027, tap «Σήμερα» | `calendar/WeeklyModeCalendarActivity.kt:114` | yes `calendar-month-card.component.html:44` | any |
| C-CAL-07 | Month title shortened («Δεκ 2026») and «Σήμερα» icon-only at large text | Settings → largest font scale → Calendar, narrow phone | `calendar/ui/WeeklyModeCalendarScreen.kt:242`, `:385` | yes `calendar-month-card.component.html:24`, `:48` | any |
| C-CAL-08 | Month/year picker dialog open (year stepper, 3x4 short month chips, current month selected) | Tap the month title | `calendar/ui/WeeklyModeCalendarScreen.kt:213`, `:967` | yes `month-year-picker.component.html:1` | any |
| C-CAL-09 | Picker year at min 1900 / max 2100 (− or + disabled) | In the picker step the year down to 1900, then up to 2100 | `calendar/ui/WeeklyModeCalendarScreen.kt:1007`, `:1021` | yes `month-year-picker.component.html:17`, `:29` | any |
| C-CAL-10 | Picker confirmed → new month shown; Cancel/outside tap → unchanged | Picker → 2027 → «Μαρ» → OK; repeat with Cancel | `calendar/WeeklyModeCalendarActivity.kt:126` | yes `calendar.page.html:143`, `:144` | any |
| C-CAL-11 | Regular week: tone name + week range + «Αναστάσιμα του ήχου» button | Select 2026-12-15 | `calendar/ui/WeeklyModeCalendarScreen.kt:678`, `:692` | yes `calendar.page.html:54`, `:60` | any |
| C-CAL-12 | Holy Week: «χωρίς ήχο εβδομάδας» headline, no Anastasimatarion button | Select 2026-04-07 (Pascha 2026-04-12) | `calendar/WeeklyModeCalendarActivity.kt:197`, `calendar/ui/WeeklyModeCalendarScreen.kt:692` | yes `calendar.page.ts:123`, `calendar.page.html:60` | any |
| C-CAL-13 | Bright Week: «Διακαινήσιμος – ήχος ημέρας: …», button present | Select 2026-04-14 | `calendar/WeeklyModeCalendarActivity.kt:196` | yes `calendar.page.ts:121` | any |
| C-CAL-14 | Week of Pentecost: no tone, no button | Select 2026-06-02 | `calendar/WeeklyModeCalendarActivity.kt:198` | yes `calendar.page.ts:125` | any |
| C-CAL-15 | Primary celebration block with badge, title, description | Select 2026-01-01 | `calendar/ui/WeeklyModeCalendarScreen.kt:766`, `:780`, `:788` | yes `calendar.page.html:149` | any |
| C-CAL-16 | Extra celebrations collapsed («+N ακόμη») | Select 2026-01-01 (2 extras) | `calendar/ui/WeeklyModeCalendarScreen.kt:729` | yes `calendar.page.html:86` | any |
| C-CAL-17 | Extra celebrations expanded (collapses again on another date) | Same, tap the toggle; then pick 2026-01-02 and back | `calendar/ui/WeeklyModeCalendarScreen.kt:730`, `:756` | yes `calendar.page.html:104` | any |
| C-CAL-18 | Coverage notice: celebrations complete, readings missing | Select any day of 2027 (e.g. 2027-03-10) | `calendar/WeeklyModeCalendarActivity.kt:214`, `calendar/ui/WeeklyModeCalendarScreen.kt:725` | yes `calendar.page.html:82` | any |
| C-CAL-19 | Coverage notice: partial month (only fixed feasts) | Select a day in 2031 or later (e.g. 2031-05-05) | `calendar/WeeklyModeCalendarActivity.kt:216` | yes `calendar-screen.ts:96` | any |
| C-CAL-20 | Coverage notice: no data for month (default «normal day» block + notice) | Select 2025-12-10 | `calendar/WeeklyModeCalendarActivity.kt:217`, `calendar/CalendarCelebrationsRepository.kt:45` | yes `calendar.page.html:82`, `logic/calendar/celebrations.ts:121` | any |
| C-CAL-21 | Readings card: Apostle and Gospel rows (tap → reading text) | Select 2026-05-31 (1 Apostle, 2 Gospel) | `calendar/ui/WeeklyModeCalendarScreen.kt:898`, `:913` | yes `calendar.page.html:166` | any |
| C-CAL-22 | Only one reading kind: «none for kind» line under the other | Select 2026-02-23 | `calendar/ui/WeeklyModeCalendarScreen.kt:898` | yes `calendar.page.html:178` | any |
| C-CAL-23 | No readings at all: both «none» lines + «readings empty» text | Select 2026-02-18 (or any 2027 day) | `calendar/WeeklyModeCalendarActivity.kt:183`, `calendar/ui/WeeklyModeCalendarScreen.kt:874` | yes `calendar.page.html:128` | any |
| C-CAL-24 | Screen reader on a day cell («28 Ιουνίου 2026, Θρησκευτική εορτή») and month button | TalkBack on, focus a dotted day and the month title | `calendar/WeeklyModeCalendarActivity.kt:234`, `calendar/ui/WeeklyModeCalendarScreen.kt:374` | yes `calendar-month-card.component.html:87`, `:18` | phone |

## Reading text → `/calendar/reading`
Native sources: `app/src/main/java/com/johnchourp/learnbyzantinemusic/calendar/ReadingTextActivity.kt`, `calendar/ui/ReadingTextScreen.kt` · Ionic sources: `ionic/src/app/pages/reading-text/reading-text.page.html`, `reading-text.page.ts`

| ID | State | How to reach it | Native evidence | Ionic | Device |
|---|---|---|---|---|---|
| C-READ-01 | Loading: «Φόρτωση…» in reference and text cards, no mode chips | Open the reading screen on a cold process (process death while on it, then return) | `calendar/ReadingTextActivity.kt:23`, `calendar/ui/ReadingTextScreen.kt:82`, `:119` | yes `reading-text.page.html:7`, `:47` | any |
| C-READ-02 | Reading shown, Αρχαία selected (default) | Calendar → 2026-01-01 → tap the Apostle reading | `calendar/ui/ReadingTextScreen.kt:95`, `:126` | yes `reading-text.page.html:20`, `:52` | any |
| C-READ-03 | Νεοελληνικά selected (crossfade to modern text) | Same, tap «Νεοελληνικά» | `calendar/ui/ReadingTextScreen.kt:107`, `:128` | yes `reading-text.page.html:32` | any |
| C-READ-04 | Long passage, scrolled to the end | Calendar → 2026-05-29 → the longest reading (≈5,000 chars) | `calendar/ui/ReadingTextScreen.kt:63` | yes `reading-text.page.html:53` | any |
| C-READ-05 | Reading not found: missing reference + missing content text, no chips | Open with an unknown id/date (native: intent extras; Ionic: `/calendar/reading?id=x&date=2026-01-01`) | `calendar/ReadingTextActivity.kt:50`, `:60`, `calendar/ui/ReadingTextScreen.kt:87`, `:135` | yes `reading-text.page.html:13`, `:54` | any |

## Anastasimatarion → `/anastasimatarion`
Native sources: `app/src/main/java/com/johnchourp/learnbyzantinemusic/anastasimatarion/AnastasimatarionActivity.kt`, `anastasimatarion/ui/AnastasimatarionScreen.kt`, `anastasimatarion/AnastasimatarionWeekMode.kt` · Ionic sources: `ionic/src/app/pages/anastasimatarion/anastasimatarion.page.html`, `anastasimatarion.page.ts`

| ID | State | How to reach it | Native evidence | Ionic | Device |
|---|---|---|---|---|---|
| C-ANA-01 | Default: current week's mode selected, badge «Ήχος της εβδομάδας: …», service cards | Home → Anastasimatarion on a weekday (e.g. Tue 2026-12-15) | `anastasimatarion/AnastasimatarionActivity.kt:98`, `anastasimatarion/ui/AnastasimatarionScreen.kt:185` | yes `anastasimatarion.page.html:25`, `:32` | any |
| C-ANA-02 | Another mode selected: extra «Δείχνει: …» line above the badge | Tap a different mode chip | `anastasimatarion/ui/AnastasimatarionScreen.kt:173` | yes `anastasimatarion.page.html:21` | any |
| C-ANA-03 | Opened from Calendar on another week's mode (chip row scrolled to it, «Δείχνει» shown) | Calendar → a week in a different tone → «Αναστάσιμα του ήχου» | `anastasimatarion/AnastasimatarionActivity.kt:40`, `anastasimatarion/ui/AnastasimatarionScreen.kt:146` | yes `anastasimatarion.page.ts:197` | any |
| C-ANA-04 | Saturday from 12:00: badge «Από τον εσπερινό απόψε: …» with the next week's mode | Device clock Saturday 2026-12-19 13:00 | `anastasimatarion/AnastasimatarionWeekMode.kt:41` | yes `anastasimatarion.page.html:27` | any |
| C-ANA-05 | Bright Week: badge «Ήχος της ημέρας: …» | Device date 2026-04-14 morning | `anastasimatarion/AnastasimatarionWeekMode.kt:49` | yes `anastasimatarion.page.html:27` | any |
| C-ANA-06 | Week with no tone: no badge, first mode selected, no «Δείχνει» | Device date 2026-04-07 (Holy Week) | `anastasimatarion/AnastasimatarionWeekMode.kt:51`, `anastasimatarion/ui/AnastasimatarionScreen.kt:185` | yes `anastasimatarion.page.html:25` | any |
| C-ANA-07 | No recordings folder chosen: hint under the list, no count badges | Fresh install (Recordings folder never chosen) → Anastasimatarion | `anastasimatarion/ui/AnastasimatarionScreen.kt:120` | yes `anastasimatarion.page.html:76` | any |
| C-ANA-08 | Hymn rows with recording count badge (mic + N) | Choose Recordings folder; record 2 takes for mode 1 hymn 02; back | `anastasimatarion/ui/AnastasimatarionScreen.kt:254`, `anastasimatarion/AnastasimatarionActivity.kt:60` | yes `anastasimatarion.page.html:61` | phone |
| C-ANA-09 | Hymn with a note line (e.g. «Ψαλμός 140») | Mode 1 → Εσπερινός → hymn 01 | `anastasimatarion/ui/AnastasimatarionScreen.kt:246` | yes `anastasimatarion.page.html:54` | any |
| C-ANA-10 | Catalog load failed: only the error hint | Corrupt/missing `anastasimatarion_v1.json` (dev build only) | `anastasimatarion/ui/AnastasimatarionScreen.kt:127` | yes `anastasimatarion.page.html:80` | any |

## Hymn (incl. recording player card) → `/anastasimatarion/hymn`
Native sources: `app/src/main/java/com/johnchourp/learnbyzantinemusic/anastasimatarion/HymnActivity.kt`, `anastasimatarion/ui/HymnScreen.kt`, `recordings/ui/components/RecordingPlayerCard.kt`, `recordings/player/PlayerController.kt`, `recordings/player/InAppPlayerViewModel.kt` · Ionic sources: `ionic/src/app/pages/hymn/hymn.page.html`, `hymn.page.ts`, `ionic/src/app/recordings/player-card/recording-player-card.html`, `recording-player-card.ts`

| ID | State | How to reach it | Native evidence | Ionic | Device |
|---|---|---|---|---|---|
| C-HYMN-01 | Loading: hero, record button without folder line, empty recordings card | Open a hymn; capture before the folder read ends | `anastasimatarion/HymnActivity.kt:177`, `anastasimatarion/ui/HymnScreen.kt:126`, `:158` | yes `hymn.page.html:10`, `:24` | any |
| C-HYMN-02 | No recordings folder: «διάλεξε πρώτα φάκελο» hint; record button still enabled | Fresh install → Anastasimatarion → mode 1 → hymn 02 | `anastasimatarion/ui/HymnScreen.kt:156`, `:137` | yes `hymn.page.html:24`, `:15` | any |
| C-HYMN-03 | Folder chosen, no recordings: folder path line + «no recordings» | Choose Recordings folder → hymn 03 | `anastasimatarion/ui/HymnScreen.kt:127`, `:157` | yes `hymn.page.html:11`, `:28` | phone |
| C-HYMN-04 | Recordings list (name, date, Ανάλυση, Άνοιγμα) | Record 2 takes on hymn 02 → back to the hymn | `anastasimatarion/ui/HymnScreen.kt:158`, `:176` | yes `hymn.page.html:32` | phone |
| C-HYMN-05 | Recording without a date (lastModified 0): name only | Recording file whose provider reports no modified time | `anastasimatarion/ui/HymnScreen.kt:195` | yes `hymn.page.html:37` | phone |
| C-HYMN-06 | Hymn not found: generic title, «hymn missing» text | Ionic `/anastasimatarion/hymn?mode=first&code=99`; native needs intent with bad code | `anastasimatarion/ui/HymnScreen.kt:108` | yes `hymn.page.html:56` | any |
| C-HYMN-07 | Opened without mode/code: native closes at once | Launch the activity with no extras / Ionic route without query | `anastasimatarion/HymnActivity.kt:70` | differs: Ionic stays and shows «hymn missing» | any |
| C-HYMN-08 | Record → Recordings screen with this hymn as target | Tap «Ηχογράφηση» | `anastasimatarion/HymnActivity.kt:104` | yes `hymn.page.html:15` | phone |
| C-HYMN-09 | Player card loading (spinner in play button, controls disabled), card scrolled into view | Tap «Άνοιγμα» on a recording | `recordings/ui/components/RecordingPlayerCard.kt:160`, `:130`, `anastasimatarion/ui/HymnScreen.kt:102` | yes `recording-player-card.html:43`, `recording-player-card.ts:71` | phone |
| C-HYMN-10 | Player playing / paused (pause↔play icon, seek slider moves) | Open a recording, tap play, then pause | `recordings/ui/components/RecordingPlayerCard.kt:164`, `:180` | yes `recording-player-card.html:45`, `:59` | phone |
| C-HYMN-11 | Player failed: «unsupported» text + «Άνοιγμα σε άλλη εφαρμογή» only | Open a file the device cannot decode (e.g. renamed .txt as .m4a in the hymn folder) | `recordings/ui/components/RecordingPlayerCard.kt:102` | yes `recording-player-card.html:19`, `:23` | phone |
| C-HYMN-12 | Open externally: system chooser; toast «no app» when none | Player → «Άνοιγμα σε άλλη εφαρμογή» (device without audio apps for toast) | `anastasimatarion/HymnActivity.kt:148`, `:154` | yes `recording-player-card.ts:162` | phone |
| C-HYMN-13 | A-B loop states: hint → «A at m:ss» with clear X → «A–B» region | Playing: tap A, then B later | `recordings/ui/components/RecordingPlayerCard.kt:203`, `:212` | yes `recording-player-card.html:81`, `:82` | phone |
| C-HYMN-14 | Loop toasts: B without A / B before A / too short | Tap B first; set A then B before it; set A then B immediately | `recordings/player/InAppPlayerViewModel.kt:123` | yes `recording-player-card.ts:168` | phone |
| C-HYMN-15 | Speed/shift changed: values shown + «Επαναφορά» button | Drag speed to 0.75x and shift to +2 | `recordings/ui/components/RecordingPlayerCard.kt:225`, `:263` | yes `recording-player-card.html:152` | phone |
| C-HYMN-16 | Tuning unavailable note (device refused speed/pitch) | File/device that rejects PlaybackParams | `recordings/ui/components/RecordingPlayerCard.kt:255` | yes `recording-player-card.html:146` | phone |
| C-HYMN-17 | Player blocked while a recording is in progress (note, all controls disabled) | Start a recording in Recordings, return to the hymn with the player open | `recordings/ui/components/RecordingPlayerCard.kt:144`, `recordings/player/PlayerController.kt:65` | yes `recording-player-card.html:30` | phone |
| C-HYMN-18 | Player closed (card gone) | Tap X on the player card | `recordings/ui/components/RecordingPlayerCard.kt:97`, `anastasimatarion/ui/HymnScreen.kt:102` | yes `recording-player-card.html:12`, `hymn.page.html:5` | phone |

## Notes → `/notes`
Native sources: `app/src/main/java/com/johnchourp/learnbyzantinemusic/notes/NotesActivity.kt`, `notes/NotesViewModel.kt`, `notes/ui/NotesScreen.kt`, `notes/NotesRepository.kt`, `notes/NotesBackupManager.kt` · Ionic sources: `ionic/src/app/pages/notes/notes.page.html`, `notes.page.ts`, `notes-backup-card.component.html`, `notes-list.component.html`, `notes-delete-dialog.component.html`, `ionic/src/app/notes/notes-session.ts`

| ID | State | How to reach it | Native evidence | Ionic | Device |
|---|---|---|---|---|---|
| C-NOTE-01 | First run: system folder picker opens over the screen | Fresh install → Home → Notes | `notes/NotesActivity.kt:131`, `:138` | yes `notes-session.ts:112` | any |
| C-NOTE-02 | Picker cancelled on first run: toast «folder required» and picker reopens | C-NOTE-01 → Back out of the picker | `notes/NotesActivity.kt:53` | yes `notes-session.ts:119` | any |
| C-NOTE-03 | No folder (screen behind picker): «not selected» + red dot, «never synced», all note controls disabled, «folder required» hint | Same, view the screen under the picker | `notes/ui/NotesScreen.kt:321`, `:332`, `:617`, `:577` | yes `notes-backup-card.component.html:7`, `notes.page.html:81`, `:50` | any |
| C-NOTE-04 | Folder grant refused: toast «permission error» (picker again on first run) | Pick a provider folder that refuses persistable grants | `notes/NotesActivity.kt:65` | yes `notes-session.ts:133` | phone |
| C-NOTE-05 | Folder chosen: green dot + name, banner «folder selected» | Pick `Documents/LBM-notes` | `notes/NotesViewModel.kt:79`, `notes/ui/NotesScreen.kt:510` | yes `notes-session.ts:132`, `notes.page.html:36` | any |
| C-NOTE-06 | Folder chosen, empty list: «no notes» empty state, «no note open» hint, Save/Delete disabled | Fresh folder, no notes | `notes/ui/NotesScreen.kt:242`, `:781`, `:611`, `:634` | yes `notes-list.component.html:24`, `notes.page.html:86`, `:97` | any |
| C-NOTE-07 | Saving in progress: top progress bar, stat «saving…» | Tap «Νέα σημείωση» (watch during write) or Export to a slow cloud folder | `notes/ui/NotesScreen.kt:159`, `:457` | yes `notes.page.html:3`, `:32` | any |
| C-NOTE-08 | New note created: empty title/body open, untitled row selected, banner «created», editor scrolled to top | Tap «Νέα σημείωση» | `notes/NotesViewModel.kt:104`, `notes/ui/NotesScreen.kt:728`, `:699` | yes `notes-list.component.html:17`, `notes.page.ts:107` | any |
| C-NOTE-09 | Typing with keyboard open; autosave banner «auto-saved» after 1.2 s | Title «Ήχος Α'», body 3 lines; stop typing | `notes/NotesViewModel.kt:192`, `notes/ui/NotesScreen.kt:602` | yes `notes.page.html:69` | any |
| C-NOTE-10 | Long note body (field grows, list row 2-line ellipsis) | Paste ~2,000 chars into the body | `notes/ui/NotesScreen.kt:737` | yes `notes-list.component.html:18` | any |
| C-NOTE-11 | Manual save: banner «saved» | Edit → «Αποθήκευση τώρα» | `notes/NotesViewModel.kt:137` | yes `notes.page.html:98` | any |
| C-NOTE-12 | Delete confirm dialog | Open a note → «Διαγραφή» | `notes/ui/NotesScreen.kt:266` | yes `notes-delete-dialog.component.html:4` | any |
| C-NOTE-13 | Deleted: banner «deleted», editor cleared | Confirm the dialog | `notes/NotesViewModel.kt:124` | yes `notes.page.ts:101` | any |
| C-NOTE-14 | Search with results (keyboard open) | 3 notes «Ήχος Α'», «Ήχος Β'», «Λίστα»; search «ήχος» | `notes/NotesViewModel.kt:82`, `notes/ui/NotesScreen.kt:221` | yes `notes.page.html:118` | any |
| C-NOTE-15 | Search with no results: search icon + «no results», no sub-text | Search «zzz» | `notes/ui/NotesScreen.kt:773`, `:789` | yes `notes-list.component.html:31`, `:33` | any |
| C-NOTE-16 | Backup write failed: red banner «sync failed, saved locally», red «last sync error», pending chip + count | Choose a folder, then delete/rename it in Files; edit a note | `notes/NotesRepository.kt:150`, `notes/ui/NotesScreen.kt:339`, `:362`, `:546` | yes `notes-backup-card.component.html:23`, `:32` | any |
| C-NOTE-17 | Folder lost: «not selected» text + red dot while controls stay enabled | Same as C-NOTE-16 (folderName unresolvable) | `notes/ui/NotesScreen.kt:330` | yes `notes-backup-card.component.html:15` | any |
| C-NOTE-18 | Resync: success (green) / nothing pending (gold) / failed (red) banners | With pending > 0 restore folder → «Επανασυγχρονισμός»; tap again; tap with folder still missing | `notes/NotesRepository.kt:103`, `notes/ui/NotesScreen.kt:546` | yes `notes.page.html:37` | any |
| C-NOTE-19 | Export now: banner «exported» | «Εξαγωγή τώρα» | `notes/NotesViewModel.kt:159` | yes `notes-backup-card.component.html:68` | any |
| C-NOTE-20 | Import: document picker → «imported» (replace-all) | «Εισαγωγή» → pick an exported `notes_backup*.json` | `notes/NotesActivity.kt:78`, `notes/NotesViewModel.kt:168` | yes `notes-backup-card.component.html:79` | any |
| C-NOTE-21 | Import errors: invalid JSON / newer version / read failed (red banners) | Import a .txt file; a backup with `"version": 99`; a cloud file offline | `notes/NotesRepository.kt:69`, `:78`, `:83` | yes `notes-session.ts` (keys mapped) | phone |
| C-NOTE-22 | Back with unsaved edits: flushed, reopen shows the text | Type, press Back within 1 s, reopen Notes | `notes/NotesActivity.kt:92`, `notes/NotesViewModel.kt:148` | yes `notes.page.ts:75` | any |
| C-NOTE-23 | Reopened while the last exit save still runs: progress bar under the header until it finishes | Type a long note, press Back, reopen Notes at once | `notes/NotesViewModel.kt:45-47`, `notes/ui/NotesScreen.kt:159-160` | yes, fixed by the owner's choice «as native» (2026-12-17): `notes/notes-session.ts:104-114` waits behind `AppNotes.busy` with `saving` on, `notes.page.html:3-4` | any |

## Lectern (library) → `/lectern`
Native sources: `app/src/main/java/com/johnchourp/learnbyzantinemusic/lectern/LecternActivity.kt`, `lectern/ui/LecternLibraryScreen.kt`, `lectern/LecternLibrary.kt` · Ionic sources: `ionic/src/app/pages/lectern/lectern.page.html`, `lectern.page.ts`, `ionic/src/app/lectern/lectern-shelf.ts`

| ID | State | How to reach it | Native evidence | Ionic | Device |
|---|---|---|---|---|---|
| C-LEC-01 | Empty library: «Άνοιγμα PDF», how-to card, «empty» text | Fresh install → Home → Lectern | `lectern/ui/LecternLibraryScreen.kt:98` | yes `lectern.page.html:38` | any |
| C-LEC-02 | How-to card text (volume keys / pedal) | Same | `lectern/ui/LecternLibraryScreen.kt:90` | yes `lectern.page.html:13` (iOS uses another text) | any |
| C-LEC-03 | System PDF picker open | Tap «Άνοιγμα PDF» | `lectern/LecternActivity.kt:56` | yes `lectern.page.ts:52` | any |
| C-LEC-04 | Picker cancelled: nothing changes | Picker → Back | `lectern/LecternActivity.kt:45` | yes `lectern.page.ts:53` | any |
| C-LEC-05 | Library with entries: title, «σελ. N», remove X, remove hint | Open `sample-10pages.pdf`, go to page 4, Back | `lectern/ui/LecternLibraryScreen.kt:105`, `:143`, `:110` | yes `lectern.page.html:18`, `:24`, `:40` | any |
| C-LEC-06 | Entry removed: toast «removed» | Tap X on an entry | `lectern/LecternActivity.kt:92` | yes `lectern.page.ts:71` | any |
| C-LEC-07 | Library full (100): toast, PDF still opens | Add 100 PDFs, then a 101st | `lectern/LecternActivity.kt:78` | yes `lectern.page.ts:56` | any |
| C-LEC-08 | Provider gives no lasting grant: toast «not kept», PDF opens once | Pick a PDF from a provider without persistable grants (e.g. some cloud apps) | `lectern/LecternActivity.kt:79` | yes `lectern.page.ts:56` | phone |
| C-LEC-09 | File without display name: title «untitled» | Pick a PDF from a provider returning no DISPLAY_NAME | `lectern/LecternActivity.kt:73` | yes `lectern.page.ts:54` | phone |

## Lectern Reader → `/lectern/reader`
Native sources: `app/src/main/java/com/johnchourp/learnbyzantinemusic/lectern/LecternReaderActivity.kt`, `lectern/LecternReaderViewModel.kt`, `lectern/ui/LecternReaderScreen.kt`, `lectern/LecternPdfRules.kt`, `lectern/LecternPageTurns.kt` · Ionic sources: `ionic/src/app/pages/lectern-reader/lectern-reader.page.html`, `lectern-reader.page.ts`, `ison-bar.component.html`, `page-setting-dialog.component.html`, `go-to-page-dialog.component.html`, `ionic/src/app/lectern/lectern-window-plugin.ts`

| ID | State | How to reach it | Native evidence | Ionic | Device |
|---|---|---|---|---|---|
| C-LRD-01 | Opening: top bar (title only) + spinner «Άνοιγμα…» | Open a large PDF (≈50 MB) from the library | `lectern/ui/LecternReaderScreen.kt:178` | yes `lectern-reader.page.html:100` | any |
| C-LRD-02 | Ready, first page: «1 / N», previous disabled, ison bar «set mode» | Open `sample-10pages.pdf` the first time | `lectern/ui/LecternReaderScreen.kt:379`, `:385` | yes `lectern-reader.page.html:19`, `:32` | any |
| C-LRD-03 | Last page: next disabled | Go to page 10 | `lectern/ui/LecternReaderScreen.kt:392` | yes `lectern-reader.page.html:39` | any |
| C-LRD-04 | Reopen resumes at the last page | Leave on page 4, reopen | `lectern/LecternReaderViewModel.kt:130`, `:149` | yes `lectern-reader.page.ts:264` | any |
| C-LRD-05 | Single-page PDF: page counter not tappable, no go-to dialog | Open `sample-1page.pdf` | `lectern/ui/LecternReaderScreen.kt:385`, `:212` | yes `lectern-reader.page.html:29` | any |
| C-LRD-06 | Go-to-page dialog (slider, «σελ. x / N», Go / Cancel) | Tap «1 / 10» | `lectern/ui/LecternReaderScreen.kt:413` | yes `go-to-page-dialog.component.html:4` | any |
| C-LRD-07 | Page turned by tap zones / swipe | Tap right edge, left edge; swipe left | `lectern/ui/LecternReaderScreen.kt:263`, `:276` | yes `lectern-reader.page.ts:230` | any |
| C-LRD-08 | Bars hidden (full-page view); tap middle again shows them | Tap the middle of the page | `lectern/ui/LecternReaderScreen.kt:170`, `:203` | yes `lectern-reader.page.html:1`, `:107` | any |
| C-LRD-09 | Night tint on (page, bars and system bars dark) | Tap the moon icon (app in light theme) | `lectern/ui/LecternReaderScreen.kt:400`, `:305`, `lectern/LecternReaderActivity.kt:68` | yes `lectern-reader.page.html:49`, `:94` | any |
| C-LRD-10 | Page rendering spinner / page failed text | Turn quickly through a heavy PDF; a PDF with one broken page | `lectern/ui/LecternReaderScreen.kt:292`, `:299` | yes `lectern-reader.page.html:85`, `:98` | any |
| C-LRD-11 | Failure NO_ACCESS: message + «Αφαίρεση από τη λίστα» | Add PDF from a cloud provider, revoke/clear that app's data, open entry | `lectern/ui/LecternReaderScreen.kt:328`, `:339` | yes `lectern-reader.page.html:81` | phone |
| C-LRD-12 | Failure NOT_FOUND: message + remove button (remove → back to library) | Add PDF, delete it in Files, open entry | `lectern/ui/LecternReaderScreen.kt:340`, `lectern/LecternReaderActivity.kt:108` | yes `lectern-reader.page.html:82` | any |
| C-LRD-13 | Failure PASSWORD_PROTECTED (no button) | Open `sample-password.pdf` | `lectern/ui/LecternReaderScreen.kt:341` | yes `lectern-reader.page.html:80` | any |
| C-LRD-14 | Failure DAMAGED / UNREADABLE (no button) | Open a .txt renamed to .pdf; a cloud PDF while offline | `lectern/ui/LecternReaderScreen.kt:342`, `:343` | yes `lectern-reader.page.html:80` | any |
| C-LRD-15 | Ison bar with no mode: toggle disabled, «set mode» + hint, no απήχημα | Page with no setting | `lectern/ui/LecternReaderScreen.kt:486`, `:500`, `:526` | yes `ison-bar.component.html:29`, `:45`, `:55` | any |
| C-LRD-16 | Page setting dialog, no mode yet (hint + 8 mode chips) | Tap the bar text | `lectern/ui/LecternReaderScreen.kt:580`, `:603` | yes `page-setting-dialog.component.html:1`, `:10` | any |
| C-LRD-17 | Page setting dialog with mode: shift slider (reset disabled at 0), ison selector, «clear» | In the dialog pick «Πλ. Α'» | `lectern/ui/LecternReaderScreen.kt:609`, `:662`, `:623` | yes `page-setting-dialog.component.html:23`, `:36`, `:68` | any |
| C-LRD-18 | Ison selector dropdown open (dominants / others / reset to base) | Dialog → ison selector arrow | `lectern/ui/LecternReaderScreen.kt:713` | yes `page-setting-dialog.component.html:66` | any |
| C-LRD-19 | Global voice shift note in dialog | Settings → voice shift +2 → reopen dialog | `lectern/ui/LecternReaderScreen.kt:613` | yes `page-setting-dialog.component.html:59` | any |
| C-LRD-20 | Bar on a page set here vs inherited («από τη σελ. 3») | Set mode on page 3, go to page 5 | `lectern/ui/LecternReaderScreen.kt:536`, `:539` | yes `ison-bar.component.html:51` | any |
| C-LRD-21 | Ison sounding (toggle on) | Page with mode → tap ison toggle | `lectern/ui/LecternReaderScreen.kt:484`, `lectern/LecternReaderViewModel.kt:256` | yes `ison-bar.component.html:27` | phone |
| C-LRD-22 | Απήχημα playing (stop icon, current syllable) | Tap «Απήχημα» | `lectern/ui/LecternReaderScreen.kt:558`, `:566` | yes `ison-bar.component.html:65` | phone |
| C-LRD-23 | Map from a newer app: read-only note, bar not tappable | Pages map saved with a newer codec version (inject pref) | `lectern/ui/LecternReaderScreen.kt:456`, `:495` | yes `ison-bar.component.html:1`, `:38` | any |
| C-LRD-24 | Background ison moved from outside: «παίζει ίσον από…» + «use page setting» | Background ison on; change it with notification −/+ while reader open | `lectern/ui/LecternReaderScreen.kt:464`, `:475` | yes `ison-bar.component.html:4`, `:9` | phone |
| C-LRD-25 | Background playback after leaving + lock-screen notification | «Συνέχισε στο παρασκήνιο» on, ison on, press Home / lock | `lectern/LecternReaderActivity.kt:119`, `lectern/LecternReaderViewModel.kt:311` | yes `lectern-ison.ts:47` | phone |
| C-LRD-26 | Landscape (only rotating screen) | Rotate the phone with auto-rotate on | `lectern/LecternReaderActivity.kt:44` | yes `lectern-window-plugin.ts:11` | phone |
| C-LRD-27 | Volume keys / Bluetooth pedal turn pages (no volume HUD) | Ready PDF, press volume down / pedal | `lectern/LecternReaderActivity.kt:92` | yes `lectern-reader.page.ts:144` | phone |
| C-LRD-28 | Screen stays on | Leave the reader idle past screen timeout | `lectern/LecternReaderActivity.kt:54` | yes `lectern-window-plugin.ts:11` | phone |
| C-LRD-29 | Screen reader: page image description, next/previous custom actions with bars hidden | TalkBack on, hide bars | `lectern/ui/LecternReaderScreen.kt:285`, `:302` | yes `lectern-reader.page.html:57`, `:96` | phone |

### Notes, part C
- Native's KDoc in `HymnActivity.kt` says recording is disabled when there's no folder, but `HymnScreen.kt:137` never disables the button. Rows follow the code.
- Listed as C-NOTE-23: the native Notes re-entry wait (`NotesViewModel.kt:45`, progress bar while a previous exit flush finishes). Ionic's `AppNotes` already ran the next page's read after that save; since 2026-12-17 the page also shows the saving bar meanwhile.
- Ionic-only states with no native counterpart: Notes `port_notes_load_failed`/`port_notes_change_failed` banners, the folder `failed` banner (`notes-session.ts:134`), and the Lectern library-read failure toast (`lectern.page.ts:95`).
- C-NOTE-21 and C-LRD-23 need crafted files or prefs. Sample PDFs (`sample-*.pdf`) aren't in the repo, so testers have to provide them.

## Recordings (RecordingsActivity) → `/recordings`
Native sources (evidence paths below are relative to `app/src/main/java/com/johnchourp/learnbyzantinemusic/`): `app/src/main/java/com/johnchourp/learnbyzantinemusic/recordings/RecordingsActivity.kt`, `app/src/main/java/com/johnchourp/learnbyzantinemusic/recordings/RecordingsViewModel.kt`, `app/src/main/java/com/johnchourp/learnbyzantinemusic/recordings/ui/RecordingsScreen.kt`, `app/src/main/java/com/johnchourp/learnbyzantinemusic/recordings/ui/components/RecordingListItemRow.kt`, `app/src/main/java/com/johnchourp/learnbyzantinemusic/recordings/ui/components/RecordingPlayerCard.kt`, `app/src/main/java/com/johnchourp/learnbyzantinemusic/recordings/session/RecordingSessions.kt` · Ionic sources: `ionic/src/app/pages/recordings/recordings.page.html`, `ionic/src/app/pages/recordings/recordings.page.ts`, `ionic/src/app/recordings/recordings-view.ts`, `ionic/src/app/recordings/recording-dialogs.ts`, `ionic/src/app/recordings/player-card/recording-player-card.html`, `ionic/android/app/src/main/java/com/johnchourp/learnbyzantinemusic/app/recorder/RecorderPlugin.kt`, `ionic/android/app/src/main/java/com/johnchourp/learnbyzantinemusic/app/recorder/RecordingSessions.kt`

| ID | State | How to reach it | Native evidence | Ionic | Device |
|---|---|---|---|---|---|
| D-REC-01 | Overall layout (hero, folder card, record card, format chips card, wide Start button) | Folder chosen, idle → Recordings | `recordings/ui/RecordingsScreen.kt:152-280` | yes, fixed in the page look PR: hero, folder, record, format cards, wide Start `recordings.page.html:1-323`, `src/theme/recordings-parts.scss` | any |
| D-REC-02 | First open: system folder picker opens by itself | Fresh install (no saved folder) → Recordings | `recordings/RecordingsActivity.kt:276-288` | yes, fixed in the folder-flow PR `recordings.page.ts:155-160` | phone |
| D-REC-03 | No folder chosen: «missing» folder line + red dot, «select folder first» hint row under the list, no empty state | Fresh install → Recordings → cancel the picker | `recordings/ui/RecordingsScreen.kt:270-279`, `:310-319` | yes, fixed in the page look PR: «missing» line with the red dot `recordings.page.html:20-38`, hint row under the list | phone |
| D-REC-04 | Picker cancelled on first required pick: status «folder required» + toast | Fresh install → Recordings → back out of picker | `recordings/RecordingsActivity.kt:128-133` | yes, fixed in the folder-flow PR `recordings.page.ts:261-265` | phone |
| D-REC-05 | Folder lost / permission revoked: treated as no folder, picker reopens | Choose folder → revoke access (clear URI grants / delete folder) → reopen Recordings | `recordings/RecordingsActivity.kt:276-288` | yes, fixed in the folder-flow PR `recordings.page.ts:155-160` | phone |
| D-REC-06 | Folder ready: folder name + green dot, status «ready» | Choose a folder → Recordings | `recordings/RecordingsActivity.kt:277-280`, `recordings/ui/RecordingsScreen.kt:309-319` | yes `recordings.page.html:28` | phone |
| D-REC-07 | Change-folder confirmation dialog | Tap «Change folder» (native: also with no folder) | `recordings/RecordingsActivity.kt:303-313` | yes, fixed in the folder-flow PR `recordings.page.ts:251-255` | any |
| D-REC-08 | Change folder cancelled: status «change cancelled» | Change folder → Continue → back out of picker | `recordings/RecordingsActivity.kt:134-141` | yes `recordings.page.ts:242-249` | phone |
| D-REC-09 | Folder selected status / permission error toast | Pick a folder; pick one whose grant cannot persist | `recordings/RecordingsActivity.kt:153-166` | yes, fixed in the folder-flow PR `recordings.page.ts:279-282` | phone |
| D-REC-10 | «Open folder» without folder: toast + status | No folder → tap «Open folder» | `recordings/RecordingsActivity.kt:328-331`, `recordings/ui/RecordingsScreen.kt:336-344` | differs: button disabled (deliberate) `recordings.page.html:38` | any |
| D-REC-11 | «Open folder»: chooser / «no app» toast | Folder chosen → «Open folder» (device with/without a file manager) | `recordings/RecordingsActivity.kt:349-365` | yes `recordings.page.ts:265-278` | phone |
| D-REC-12 | «Manage recordings» without folder: toast | No folder → tap «Manage recordings» | `recordings/RecordingsActivity.kt:371-373` | yes, fixed by the owner's choice «as native» (2026-12-17) `recordings.page.ts:481-490` | any |
| D-REC-13 | Indexing: linear progress bar under the hero | Folder with many files → open Recordings | `recordings/ui/RecordingsScreen.kt:168-174` | yes: native never shows it (`RecordingsViewModel.kt:48,59` only set `isIndexing = false`), and Ionic has no bar either | any |
| D-REC-14 | Recent list loading row (spinner + «loading») | Folder with recordings → open Recordings (slow storage) | `recordings/ui/RecordingsScreen.kt:142-144,258-262,755-771` | yes, fixed in the loading PR `recordings.page.html:165-172`, `recordings.page.ts:99-104` | any |
| D-REC-15 | Recent list empty (icon, «no recordings», hint) | Folder chosen, never recorded | `recordings/ui/RecordingsScreen.kt:145-147,264-268,716-752` | yes `recordings.page.html:138-140` | any |
| D-REC-16 | Recent list with rows (name + parent path), max 10 | Make 11+ recordings | `recordings/ui/RecordingsScreen.kt:241-256`, `recordings/RecordingsViewModel.kt:113` | yes `recordings.page.html:142-164` | phone |
| D-REC-17 | Long file name in recent row: one line, ellipsis | Rename a recording to 80+ chars | `recordings/ui/components/RecordingListItemRow.kt:106-120` | yes, fixed in the menus PR: one line, «…» `recordings.page.scss:48-61` | any |
| D-REC-18 | Row menu open (Open, Analyze, Rename, Share, Delete) | Recent row → ⋮ | `recordings/ui/components/RecordingListItemRow.kt:123-170` | yes, fixed in the menus PR: dropdown menu under ⋮, native order `recordings.page.ts:58-64`, `recordings.page.html:154-158` | any |
| D-REC-19 | Format chips + description box; selection persists | Tap each format chip, reopen page | `recordings/ui/RecordingsScreen.kt:666-699` | yes, fixed in the page look PR: chips and the gold description box `recordings.page.html:237-262`; a choice made while recording is for the next one, as natively | any |
| D-REC-20 | Target label banner («for: <hymn>») | Open Recordings from a hymn's record action (Anastasimatarion) | `recordings/ui/RecordingsScreen.kt:383-398` | yes `recordings.page.html:60-64` | any |
| D-REC-21 | Idle: mic icon, caption «ready», Start enabled | Folder chosen, idle | `recordings/ui/RecordingsScreen.kt:437-450,511-516,866` | yes, fixed in the page look PR: mic icon, «ready», wide Start `recordings.page.html:106-110,128-140` | any |
| D-REC-22 | Start without folder: toast + folder picker opens | No folder → Start | `recordings/RecordingsActivity.kt:561-567` | yes, fixed in the folder-flow PR `recordings.page.ts:286-290`, `:323-326` | phone |
| D-REC-23 | Microphone permission prompt | Fresh install, folder chosen → Start | `recordings/RecordingsActivity.kt:569-577` | yes `RecorderPlugin.kt:92` | phone |
| D-REC-24 | Microphone denied: toast + status + ERROR state (error icon, crimson text) | Deny the prompt | `recordings/RecordingsActivity.kt:110-118`, `recordings/ui/RecordingsScreen.kt:505-510` | yes, fixed in the page look PR and the microphone PR (phone check): ERROR state, error icon and crimson line `recordings.page.ts:113-119,381`, `recordings.page.html:100-104,119-126` | phone |
| D-REC-25 | Notifications permission prompt (Android 13+, once) | Fresh install, grant mic → first recording | `recordings/RecordingsActivity.kt:584-591` | yes `RecorderPlugin.kt:107` | phone |
| D-REC-26 | Recording: pulsing red dot, running MM:SS, Pause + Stop | Start | `recordings/ui/RecordingsScreen.kt:400-413,451-488,498` | yes `recordings.page.html:71-99` | phone |
| D-REC-27 | Paused: grey dot, timer held, Resume + Stop | Recording → Pause | `recordings/ui/RecordingsScreen.kt:467-473,504` | yes, fixed in the page look PR: grey dot, timer held, Resume + Stop `recordings.page.html:96-97,141-175` | phone |
| D-REC-28 | Saving: spinner, Pause/Stop shown but disabled | Stop a long FLAC/AAC recording | `recordings/ui/RecordingsScreen.kt:458,477,499-503` | yes, fixed in the page look PR: spinner, Pause and Stop shown but disabled `recordings.page.html:98-99,150-175` | phone |
| D-REC-29 | Saved: status «saved <file>» + toast | Record → Stop | `recordings/session/RecordingSessions.kt:71,82-93` | yes `recordings-view.ts:24-27`, `ionic/android/app/src/main/java/com/johnchourp/learnbyzantinemusic/app/recorder/RecordingSessions.kt:79` | phone |
| D-REC-30 | Saved as WAV fallback (transcode failed): long status/toast | Device where chosen codec fails | `recordings/session/RecordingSessions.kt:82-83` | yes `recordings-view.ts:27` | phone |
| D-REC-31 | Kept in app / save failed / start failed status | Revoke folder access mid-recording; mic busy at start | `recordings/session/RecordingSessions.kt:85-87`, `recordings/ui/RecordingsScreen.kt:870` | yes `recordings-view.ts:28-33` | phone |
| D-REC-32 | Old «saved» not shown on next visit | Save → leave → reopen Recordings | `recordings/RecordingsActivity.kt:255-263` | yes `recordings-view.ts:52-53` | phone |
| D-REC-33 | Pending section «Not saved yet» rows (duration · label, Save, Delete) | Produce a kept-in-app recording (D-REC-31) | `recordings/ui/RecordingsScreen.kt:210-221,565-663` | yes `recordings.page.html:104-125` | phone |
| D-REC-34 | Pending row busy: spinner, buttons disabled | Tap Save on a pending row | `recordings/ui/RecordingsScreen.kt:627-653` | yes, fixed in the page look PR: spinner on the busy row, buttons disabled `recordings.page.html:200-206` | phone |
| D-REC-35 | Pending Save without folder: toast + picker | Pending row, no folder → Save | `recordings/RecordingsActivity.kt:629-636` | yes, fixed in the folder-flow PR `recordings.page.ts:362-366` | phone |
| D-REC-36 | Pending delete confirm dialog | Pending row → Delete | `recordings/RecordingsActivity.kt:640-651` | yes `recordings.page.ts:334-341` | any |
| D-REC-37 | Back while recording/paused: Stop & save / Discard / Cancel dialog | Recording → back arrow or system back | `recordings/RecordingsActivity.kt:670-686` | yes `recordings.page.ts:398-422` | phone |
| D-REC-38 | Recording continues with screen off; notification shown | Start → lock screen / home | `recordings/RecordingsActivity.kt:606-610` | yes `ionic/android/app/src/main/java/com/johnchourp/learnbyzantinemusic/app/recorder/RecordingService.kt` | phone |
| D-REC-39 | Player card loading (spinner in play button, controls disabled) | Tap a recent row | `recordings/ui/components/RecordingPlayerCard.kt:160`, `:130` | yes `recording-player-card.html:43`, `recording-player-card.ts:71` | phone |
| D-REC-48 | Player playing / paused (pause↔play icon, seek slider moves) | Tap a recent row, tap play, then pause | `recordings/ui/components/RecordingPlayerCard.kt:164`, `:180` | yes `recording-player-card.html:45`, `:59` | phone |
| D-REC-49 | A-B loop states: hint → «A at m:ss» with clear X → «A–B» region | Playing: tap A, then B later | `recordings/ui/components/RecordingPlayerCard.kt:203`, `:212` | yes `recording-player-card.html:81`, `:82` | phone |
| D-REC-50 | Speed/shift changed: values shown + «Επαναφορά» button | Drag speed to 0.75x and shift to +2 | `recordings/ui/components/RecordingPlayerCard.kt:225`, `:263` | yes `recording-player-card.html:152` | phone |
| D-REC-51 | Player closed with X: card gone, list as before | Open the player, tap X | `recordings/ui/components/RecordingPlayerCard.kt:94-97` | yes `recording-player-card.html:10-15` | any |
| D-REC-52 | Player → «Άνοιγμα σε άλλη εφαρμογή»: system chooser; with no app, «no app» toast and status line | Open a recording in the player, tap open in another app (device without audio apps for the toast) | `recordings/RecordingsActivity.kt:528-545` | yes, fixed in the removed-files PR `recording-player-card.ts:164`, `recordings.page.ts:391-393` | phone |
| D-REC-53 | Loop toasts: B without A / B before A / too short | Playing: tap B first; set A then B before it; set A then B at once | `recordings/player/InAppPlayerViewModel.kt:123` | yes `recording-player-card.ts:148`, `:152`, `:166-169` | phone |
| D-REC-40 | Player failed: «unsupported» + «Open in another app» | Play a file the device cannot decode | `recordings/ui/components/RecordingPlayerCard.kt:102-115` | yes `recording-player-card.html:19-27` | phone |
| D-REC-41 | Player blocked while recording (text, controls disabled) | Open player → Start recording | `recordings/ui/components/RecordingPlayerCard.kt:144-151` | yes `recording-player-card.html:30-31` | phone |
| D-REC-42 | Player tuning unavailable text | Device without pitch/speed support | `recordings/ui/components/RecordingPlayerCard.kt:255-260` | yes `recording-player-card.html:146-148` | phone |
| D-REC-43 | Rename dialog (keyboard open) + invalid / exists / renamed / failed toasts | Row ⋮ → Rename; try blank, existing name, valid | `recordings/RecordingsActivity.kt:409-465` | yes `recording-dialogs.ts:81-110` | any |
| D-REC-44 | Delete confirm + deleted / failed toasts | Row ⋮ → Delete | `recordings/RecordingsActivity.kt:379-406` | yes `recording-dialogs.ts:114-138` | any |
| D-REC-45 | Share sheet / «share failed» toast | Row ⋮ → Share | `recordings/RecordingsActivity.kt:476-494` | yes `recordings.page.ts:378-383` | phone |
| D-REC-46 | Recording deleted outside app → open/share: «removed» toast, row dropped | Delete file in Files app → tap row / Share | `recordings/RecordingsActivity.kt:477-480,501-503,655-662` | yes, fixed in the removed-files PR `recordings.page.ts:385-401`, `:432-433` | phone |
| D-REC-47 | Rename/delete of a file removed outside the app: error text and status line | Delete file in Files app → rename or delete it from Recordings | `recordings/RecordingsActivity.kt:450-451`, `:655-657` | yes, fixed in the removed-files PR `recordings.page.ts:439-446`, `recording-dialogs.ts:85,107,119,136` | phone |

## Recordings Manager (RecordingsManagerActivity) → `/recordings/manage`
Native sources: `app/src/main/java/com/johnchourp/learnbyzantinemusic/recordings/RecordingsManagerActivity.kt`, `app/src/main/java/com/johnchourp/learnbyzantinemusic/recordings/RecordingsManagerViewModel.kt`, `app/src/main/java/com/johnchourp/learnbyzantinemusic/recordings/ui/RecordingsManagerScreen.kt`, `app/src/main/java/com/johnchourp/learnbyzantinemusic/recordings/ui/components/ManagerListItemRow.kt` · Ionic sources: `ionic/src/app/pages/recordings-manager/recordings-manager.page.html`, `ionic/src/app/pages/recordings-manager/recordings-manager.page.ts`, `ionic/src/app/pages/recordings-manager/recordings-manager.page.scss`, `ionic/src/app/recordings/recording-dialogs.ts`

| ID | State | How to reach it | Native evidence | Ionic | Device |
|---|---|---|---|---|---|
| D-MGR-01 | No folder / access lost: toast «select folder first», screen closes | Revoke folder access → open manager (e.g. deep link / back stack) | `recordings/RecordingsManagerActivity.kt:66-71` | yes, fixed in the folder-flow PR `recordings-manager.page.ts:160-167` | phone |
| D-MGR-02 | Folder unreadable after scan | Delete the folder outside the app with manager open, return | — (native closes only at start) | differs: Ionic-only inline «missing» `recordings-manager.page.ts:206-210` | phone |
| D-MGR-03 | Root listing: breadcrumb «<root> /», folders and audio rows with type label | Folder with sub-folders and files → manager | `recordings/ui/RecordingsManagerScreen.kt:192-206,278-287` | yes `recordings-manager.page.html:23-26,80-101` | phone |
| D-MGR-04 | Indexing bar under hero (on every resume) | Open manager / return to it | `recordings/ui/RecordingsManagerScreen.kt:148-154`, `recordings/RecordingsManagerViewModel.kt:219` | yes, fixed in the loading PR `recordings-manager.page.html:10-13`, `recordings-manager.page.ts:200-202` | any |
| D-MGR-05 | Loading/paging row (spinner + «loading») | Folder with 100+ items → scroll to end | `recordings/ui/RecordingsManagerScreen.kt:127,208-226` | yes, fixed in the loading PR `recordings-manager.page.html:102-112`, `recordings-manager.page.ts:124-131` | any |
| D-MGR-06 | Empty folder (icon + «empty») | Create a new sub-folder → enter it | `recordings/ui/RecordingsManagerScreen.kt:126,228-232,412-440` | yes `recordings-manager.page.html:76-77` | any |
| D-MGR-07 | At root: Back button disabled | Manager at root | `recordings/ui/RecordingsManagerScreen.kt:170,307-317` | yes, fixed in the menus PR: «Back» button beside «Create folder», off at the top `recordings-manager.page.html:33-42` | any |
| D-MGR-08 | Inside sub-folder: breadcrumb path, Back enabled; system back goes up | Tap a folder row; press back | `recordings/RecordingsManagerActivity.kt:109-110,136-148` | yes `recordings-manager.page.ts:272-278,309-310` | any |
| D-MGR-09 | Search typed (keyboard open) + clear (x) | Type in search | `recordings/ui/RecordingsManagerScreen.kt:349-367` | yes `recordings-manager.page.html:43-49` | any |
| D-MGR-10 | Search with no match → empty state | Search «zzz» | `recordings/ui/RecordingsManagerScreen.kt:126` | yes `recordings-manager.page.html:76-77` | any |
| D-MGR-11 | Filter All / Folders / Audio | Tap each filter | `recordings/ui/RecordingsManagerScreen.kt:370-384` | yes `recordings-manager.page.html:63-69` | any |
| D-MGR-12 | Sort menu open (Name / Created / Updated) | Tap «Sort: …» | `recordings/ui/RecordingsManagerScreen.kt:387-405` | yes `recordings-manager.page.html:52-62` | any |
| D-MGR-13 | File row menu (Open, Rename, Move, Delete) | ⋮ on an audio row | `recordings/ui/components/ManagerListItemRow.kt:130-170` | yes, fixed in the menus PR: dropdown menu under ⋮ `recordings-manager.page.ts:68-73`, `recordings-manager.page.html:88` | any |
| D-MGR-14 | Folder row menu includes Open | ⋮ on a folder row | `recordings/ui/components/ManagerListItemRow.kt:139-147` | yes, fixed in the menus PR: «Open» for folders too, goes into it `recordings-manager.page.ts:68-73` | any |
| D-MGR-15 | Long name: one line, ellipsis | Rename an item to 80+ chars | `recordings/ui/components/ManagerListItemRow.kt:118` | yes, fixed in the menus PR: one line, «…» `recordings-manager.page.scss:57-62` | any |
| D-MGR-16 | Tap audio row → player card at top | Tap a file row | `recordings/RecordingsManagerActivity.kt:324-337`, `recordings/ui/RecordingsManagerScreen.kt:158-162` | yes `recordings-manager.page.html:17-18` | phone |
| D-MGR-17 | File removed outside app → tap: «entry removed» toast + reindex | Delete file in Files app → tap row | `recordings/RecordingsManagerActivity.kt:326-334` | yes, fixed in the removed-files PR `recordings-manager.page.ts:286-295` | phone |
| D-MGR-18 | Create-folder dialog (keyboard open) | Tap «New folder» | `recordings/RecordingsManagerActivity.kt:151-182` | yes `recordings-manager.page.ts:336-340` | any |
| D-MGR-19 | Create folder: invalid / created / failed toasts | Confirm blank; valid name; duplicate | `recordings/RecordingsManagerActivity.kt:162-176` | yes `recordings-manager.page.ts:350-356` | any |
| D-MGR-20 | Rename dialog prefilled with base name (no extension) | ⋮ → Rename | `recordings/RecordingsManagerActivity.kt:185-202` | yes `recording-dialogs.ts:81-91` | any |
| D-MGR-21 | Rename outcome toasts (invalid, renamed, exists, removed, failed) | Rename to blank / new / existing name | `recordings/RecordingsManagerActivity.kt:205-236` | yes `recording-dialogs.ts:95-108` | any |
| D-MGR-22 | Delete confirm: file wording vs folder wording | ⋮ → Delete on a file, then on a folder | `recordings/RecordingsManagerActivity.kt:245-282` | yes `recording-dialogs.ts:114-127` | any |
| D-MGR-23 | Delete outcome toasts (deleted, removed, failed) | Confirm delete | `recordings/RecordingsManagerActivity.kt:262-276` | yes `recording-dialogs.ts:129-136` | any |
| D-MGR-24 | Move target dialog: source name, search, folder list (own parent excluded) | ⋮ → Move | `recordings/ui/RecordingsManagerScreen.kt:113-123,443-520` | yes, fixed in the menus PR: dialog with the source name, search and folder list `recordings-manager.page.html:106-144` | any |
| D-MGR-25 | Move target search with no match → empty list | Move → type «zzz» | `recordings/ui/RecordingsManagerScreen.kt:118-122` | yes `recordings-manager.page.html:118-131` | any |
| D-MGR-26 | Move confirm dialog («from → to») | Move → pick a folder | `recordings/RecordingsManagerActivity.kt:285-320` | yes `recordings-manager.page.ts:385-395` | any |
| D-MGR-27 | Move outcome toasts (success, same parent, invalid target, failed) | Move file; move folder into itself | `recordings/RecordingsManagerActivity.kt:296-314` | yes `recordings-manager.page.ts:397-402` | any |
| D-MGR-28 | Player → «Άνοιγμα σε άλλη εφαρμογή»: system chooser; with no app, «no app» toast | Open a file in the manager's player, tap open in another app (device without audio apps) | `recordings/RecordingsManagerActivity.kt:372-392` | yes `recording-player-card.ts:160-163` | phone |

The page was drawn again with the native look (hero, cards, chips, a card per row) on 2026-12-18 (ClickUp `1amndjntq9h`): the `recordings-manager.page.html`, `.scss` and `.ts` line numbers above are from before it.

The manager's player card is the same component as on Recordings (`recordings/ui/RecordingsManagerScreen.kt:160`, Ionic `recordings-manager.page.html:18`). Its other states are captured once, as D-REC-39..42, 48..51, 53; D-MGR-16 and D-MGR-28 cover what the manager does differently.

## Recording Analysis (RecordingAnalysisActivity) → `/recordings/analysis`
Native sources: `app/src/main/java/com/johnchourp/learnbyzantinemusic/recordings/analysis/RecordingAnalysisActivity.kt`, `app/src/main/java/com/johnchourp/learnbyzantinemusic/recordings/analysis/ui/RecordingAnalysisScreen.kt`, `app/src/main/java/com/johnchourp/learnbyzantinemusic/recordings/analysis/ui/PitchDiagram.kt` · Ionic sources: `ionic/src/app/pages/recording-analysis/recording-analysis.page.html`, `ionic/src/app/pages/recording-analysis/recording-analysis.page.ts`

| ID | State | How to reach it | Native evidence | Ionic | Device |
|---|---|---|---|---|---|
| D-ANA-01 | No recording given: screen closes at once | Open analysis without uri | `recordings/analysis/RecordingAnalysisActivity.kt:51-54` | yes `recording-analysis.page.ts:116-119` | any |
| D-ANA-02 | Hero with recording name (long name) | Recordings → row ⋮ → Analyze (80+ char name) | `recordings/analysis/ui/RecordingAnalysisScreen.kt:105-111` | yes `recording-analysis.page.html:14` | any |
| D-ANA-03 | Decoding: text + indeterminate bar | Analyze a long FLAC/AAC recording | `recordings/analysis/ui/RecordingAnalysisScreen.kt:223-235` | yes `recording-analysis.page.html:49-51` | phone |
| D-ANA-04 | Analyzing: text + determinate progress | Same, after decoding | `recordings/analysis/ui/RecordingAnalysisScreen.kt:232-233` | yes `recording-analysis.page.html:52-54` | phone |
| D-ANA-05 | Failed: crimson text + Retry | Analyze a recording whose file was corrupted/removed outside the app | `recordings/analysis/ui/RecordingAnalysisScreen.kt:239-242`, `recordings/analysis/RecordingAnalysisActivity.kt:176-178` | yes `recording-analysis.page.html:55-59` | phone |
| D-ANA-06 | No pitch found | Record 5 s of silence → Analyze | `recordings/analysis/ui/RecordingAnalysisScreen.kt:244-248` | yes `recording-analysis.page.html:61-62` | phone |
| D-ANA-07 | Ready: sung card (summary, green/orange chips), pitch diagram + legend | Record a sung scale → Analyze | `recordings/analysis/ui/RecordingAnalysisScreen.kt:126-152,256-284` | yes `recording-analysis.page.html:66-90` | phone |
| D-ANA-08 | Mode / start-phthong chips change and persist | Tap another mode and start; reopen | `recordings/analysis/ui/RecordingAnalysisScreen.kt:172-218`, `recordings/analysis/RecordingAnalysisActivity.kt:185-197` | yes `recording-analysis.page.html:17-46` | any |
| D-ANA-09 | Compare empty: hint, backspace disabled | Ready state, no expected notes | `recordings/analysis/ui/RecordingAnalysisScreen.kt:308,314-315` | yes `recording-analysis.page.html:104-116` | phone |
| D-ANA-10 | Compare filled: expected chips, score (green ≥80% / orange), steps match/sub/missing/extra, extras line | Tap expected phthongs | `recordings/analysis/ui/RecordingAnalysisScreen.kt:316-390` | yes `recording-analysis.page.html:117-143` | phone |
| D-ANA-11 | Exercise picker with list | «From my exercises» with saved Melody Trainer exercises | `recordings/analysis/ui/RecordingAnalysisScreen.kt:421-437` | yes, fixed in the menus PR: dialog with the list `recording-analysis.page.html:149-190`, `recording-analysis.page.ts:197-205` | any |
| D-ANA-12 | Exercise picker: none saved / newer format | «From my exercises» with no exercises | `recordings/analysis/ui/RecordingAnalysisScreen.kt:425-427` | yes `recording-analysis.page.ts:193-199` | any |
| D-ANA-13 | Replace-melody confirm | Expected notes entered → pick an exercise | `recordings/analysis/ui/RecordingAnalysisScreen.kt:408-419` | yes `recording-analysis.page.ts:219-229` | any |

### Notes, part D
- Native Recordings Manager has no Share action and no multi-selection mode (`ManagerListItemRow.kt:139-170`); none were listed. Ionic doesn't have them either.
- Native manager `statusMessage` is only ever set to "" (`RecordingsManagerViewModel.kt:84-228`), so its status line never shows; no row.
- Ionic shows an extra «recordings unavailable» state in the browser (`recordings.page.html:19-21`, `recordings-manager.page.html:15-16`) that has no native counterpart.
- Ionic-only: in «Σύγκριση με τη μελωδία» of D-ANA-10 (ClickUp 1amndjnrnee), a ✓, ✗ or + is a button of 48 px, with a hint over
  them. A press brings the page up to «Διάγραμμα», scrolls it to the note and draws a line around it; «Πίσω στη σύγκριση» under
  the diagram goes back to that step. A – was not sung and stays text. Another melody or scale leaves no note outlined.
- I could not confirm from code that Ionic's iOS recorder matches the Android-plugin rows (D-REC-23/25/29/38).
- Listed as D-REC-47. Recordings page, rename/delete REMOVED: native uses `recordings_error_removed` and also sets the status line (`RecordingsActivity.kt:450-451,655-657`). Ionic uses `recordings_manage_error_entry_removed` as a toast only (`recording-dialogs.ts:106,134`). The text may differ.

