# Logic port: Kotlin → TypeScript (ClickUp 1amndjntq97)

Subtask 03 ports the app's pure logic to TypeScript in five PRs: music and scales, calendar, theory search,
practice, trainers. Each PR proves equivalence with **golden fixtures**: JSON that the Kotlin code writes and the
TypeScript specs compare against. No fixture is written by hand.

## Fixtures

- `app/src/test/.../fixtures/GoldenFixtureExportTest.kt` writes them. It runs only when Gradle gets the property,
  so ordinary test runs skip it:

  ```bash
  ./gradlew :app:testDebugUnitTest -Plbm.exportFixtures=$PWD/ionic/src/app/logic/fixtures --tests '*GoldenFixtureExportTest'
  ```

- They live in `ionic/src/app/logic/fixtures/`. Re-export after any change to the Kotlin logic they cover, and
  commit the result with the change.
- Inputs are generated (ranges, every sign, every mode) or read from the app's own resources (the απηχήματα
  from `strings.xml`).
- Specs compare with `fixtureMismatches` (`src/app/logic/testing/fixture-match.ts`). Everything is exact (text,
  μόρια, ticks, milliseconds, counts, chosen rungs), except non-integer results of `2^x` and `log2`: Java and
  JavaScript compute those with different libraries, and they may differ by at most 4 ulp (measured: ≤ 2 ulp on
  about 1 value in 10). A deviation in μόρια, a difference of two close numbers, is held to 1e-12 μόρια instead.
  The Kotlin tests themselves compare these values with deltas of 1e-12 to 1e-6.

## PR 1: music and scales

TypeScript in `src/app/logic/music/` and `src/app/logic/modes/`; 02's `src/app/audio/tuning.ts` is reused as-is.

| Kotlin test | TypeScript coverage | Notes |
| --- | --- | --- |
| `music/ByzantineTuningTest` | `music/tuning.fixtures.spec.ts` | 433 whole and 289 fractional μόρια, 200 frequencies |
| `music/PitchRatioTest` | `music/tuning.fixtures.spec.ts` | `ratioForMoria` over −36 … 36 in quarters |
| `music/MoriaTest` | — | `Moria` is a plain number in TypeScript; its arithmetic is covered through the ladders |
| `music/PhthongTest` | `music/phthong.fixtures.spec.ts` | every name × octave −3 … 3: label, parse, next, order |
| `music/PhthongRenderingParityTest` | `music/phthong.fixtures.spec.ts` | same labels for every base and octave count |
| `music/PhthongNamesAreFrozenTest` | `music/phthong.fixtures.spec.ts` | names, order and source letters |
| `music/OnePhthongModelTest` | — | scans the Kotlin code for a second enum; TypeScript has one `PhthongName` |
| `music/OneOctaveMarkPerDirectionTest` | — | scans Kotlin code and strings; the TypeScript renderer is the only one |
| `music/ModeTest` | `music/modes-and-profiles.fixtures.spec.ts` | keys, numbers, martyriai, folders, tone index |
| `music/BaseShiftRangeTest` | `music/modes-and-profiles.fixtures.spec.ts` | clamp −60 … 60, combined shifts |
| `music/IntonationProfileTest` | `music/modes-and-profiles.fixtures.spec.ts` | constants, wait levels, samples and frames |
| `music/OneToleranceOnEveryScreenTest` | `music/modes-and-profiles.fixtures.spec.ts` | the same constants; the screen scan is Kotlin-only |
| `music/SingleIntonationSourceTest` | — | scans the Kotlin code for copies of the profile |
| `music/SingleTuningSourceTest` | — | scans the Kotlin code for a second `2^(m/72)` |
| `music/ModeLadderTest` | `modes/scales.fixtures.spec.ts` | 100 ladders and 72 shorter ones |
| `music/NearestRungFirstTest` | `modes/ladder-pitch-mirror.fixtures.spec.ts` | 162 pitches on 16 ladders |
| `music/TimeRulesTest` | `music/rhythm.fixtures.spec.ts` | 2,129 melodies, 1,467 with problems |
| `music/TimeSignIdsTest` | `music/rhythm.fixtures.spec.ts` | the 18 signs, ids and shares |
| `music/ShownBeats` (helper) | — | reads the beat labels the screens show from `strings.xml`: with i18n (04) |
| — | `music/rhythm.fixtures.spec.ts` | `beatsToString` for −30 … 60 ticks, `millisAt`, `nearest` |
| `modes/EightModeScaleDefinitionsTest` | `modes/scales.fixtures.spec.ts` | the four scales, summaries, references |
| `modes/ModeScaleFrequenciesTest` | `modes/scales.fixtures.spec.ts` | `frequenciesTopToBottom` for all 100 ladders |
| `modes/ApichimaSequenceTest` | `modes/apichima.fixtures.spec.ts` | all 10 απηχήματα at 3 shifts, edge cases |
| `modes/LadderPitchMirrorTest` | `modes/ladder-pitch-mirror.fixtures.spec.ts` | rung, deviation, in-tune verdict |
| `modes/ToneVoiceTest`, `modes/ToneFadeOutTest` | `audio/tone-voice.spec.ts` | ported in 02 |
| — | `music/rhythm.fixtures.spec.ts` | `RhythmTimeline`: 190 timelines at 60 and 110 bpm |

The other `modes/` tests (ison, theory catalog and search, first run, menus, shortcuts) belong to later PRs or to
the screens.

## PR 2: calendar

TypeScript in `src/app/logic/calendar/`. Dates are `LocalDate` / `YearMonth` values from `local-date.ts`, which
parses, prints and counts days the way `java.time` does; JavaScript's `Date` is used only to read the clock.

| Kotlin test | TypeScript coverage | Notes |
| --- | --- | --- |
| `calendar/OrthodoxPaschaCalculatorTest` | `calendar/liturgical-tone.fixtures.spec.ts` | Pascha for 1583 … 2300, the refusal before 1583 |
| `calendar/LiturgicalToneCycleTest` | `calendar/liturgical-tone.fixtures.spec.ts` | every day of 1900 … 2100, one character each |
| `calendar/LiturgicalToneCycleKnownFixturesTest` | `calendar/liturgical-tone.fixtures.spec.ts` | the same days; the published dates are inside them |
| `calendar/LiturgicalTonePentecostarionTest` | `calendar/liturgical-tone.fixtures.spec.ts` | 93 dates around five years' boundaries: week, kind, mode, cycle start |
| `calendar/WeeklyToneAnnouncementTest` | `calendar/tone-announcement.fixtures.spec.ts` | the vespers announcement of every day of 1900 … 2100, four times of day around the boundaries |
| `calendar/CalendarOpeningSelectionTest` | `calendar/opening-selection.fixtures.spec.ts` | 240 saved date × month × today cases, every way the parsers refuse text |
| `calendar/CalendarCelebrationsRepositoryTest` | `calendar/celebrations.fixtures.spec.ts` | 35 datasets: parse, the native error messages, every query |
| `calendar/CalendarMonthCoverageTest` | `calendar/celebrations.fixtures.spec.ts`, `calendar/celebrations.spec.ts` | the three coverages, February of a leap year, repositories built from dates |
| `calendar/CalendarMonthCoverageTest` (shipped asset) | `calendar/calendar-asset.fixtures.spec.ts` | the real asset: its hash, a hash of every day and reading parsed, each month's coverage 1900 … 2100 |
| `calendar/ParsedDatasetCacheTest` | — | parse once per process: the screen's loader, with the asset |
| `calendar/CalendarCelebrationsAssetSchemaTest` | — | build-time check of the asset, which stays in `app/` until the screen moves it; the asset spec then follows it |
| `calendar/ui/CalendarCelebrationContrastTest` | — | colours: with the screen |

Notes:

- The dataset parser matches the native one, which reads the asset with Android's `org.json`. The fixtures come
  from the JVM's `org.json` (`org.json:json`), which differs from Android's on a few malformed inputs (a `null`
  read as text, a duplicate key, text after the JSON). No case uses those; the build-time schema refuses them.
- The month grid, the tone label and the coverage notice are built in `WeeklyModeCalendarActivity`: they move
  with the calendar screen.
