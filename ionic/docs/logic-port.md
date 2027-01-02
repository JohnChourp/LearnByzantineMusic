# Logic port: Kotlin → TypeScript (ClickUp 1amndjntq97)

Subtask 03 ports the app's pure logic to TypeScript in five PRs: music and scales, calendar, theory search,
practice, trainers. Each PR proves equivalence with **golden fixtures**: JSON that the Kotlin code writes and the
TypeScript specs compare against. No fixture is written by hand.

Since 2026-12-26 (ClickUp 1amndjntq9k) the Ionic app keeps its own texts, colours, pictures, setting names, datasets and
version. The native app was removed in January 2027 and stands in the tag `archive/native-kotlin-v1`, with the ones it had at
2.0.2. A path below that starts with `app/`, and every Kotlin file or test named here, is in that tag. The texts are
`src/app/i18n/strings/{el,en}.json`, and the native tests that guard the theory in them are here too: see
[The texts](#the-texts-clickup-1amndjntq9k).

## Fixtures

- `app/src/test/.../fixtures/GoldenFixtureExportTest.kt` wrote them, in the native app. The last full export, on
  2026-12-26, gave the 45 files that are here, byte for byte.
- They live in `ionic/src/app/logic/fixtures/`. The Kotlin logic they cover no longer changes, so they stay as they are.
  Only new data asks for a new export: see [After new data](#after-new-data). A rule that changes on purpose here leaves the
  comparison with its fixture and gets a test of its own, as the page «Χρόες» did (`IONIC_ONLY_TOPIC_KEYS`): the fixture is
  not edited by hand.
- Inputs are generated (ranges, every sign, every mode) or read from the app's own resources (the απηχήματα
  from `strings.xml`).
- Specs compare with `fixtureMismatches` (`src/app/logic/testing/fixture-match.ts`). Everything is exact (text,
  μόρια, ticks, milliseconds, counts, chosen rungs), except non-integer results of `2^x` and `log2`: Java and
  JavaScript compute those with different libraries, and they may differ by at most 4 ulp (measured: ≤ 2 ulp on
  about 1 value in 10). A deviation in μόρια, a difference of two close numbers, is held to 1e-12 μόρια instead.
  The Kotlin tests themselves compare these values with deltas of 1e-12 to 1e-6.

### After new data

Two files describe the datasets of `src/assets/datasets/`, and their specs fail when a dataset changes:

| Dataset | Fixture | Spec |
| --- | --- | --- |
| `calendar_celebrations_v1.json` | `calendar-asset-digest.json` | `calendar/calendar-asset.fixtures.spec.ts` |
| `anastasimatarion_v1.json` | `anastasimatarion-catalog.json` | `anastasimatarion/anastasimatarion.fixtures.spec.ts` |

The exporter of the archived native app renews them. It needs JDK 21 and the Android SDK (`ANDROID_HOME`) with
`platforms;android-37.0`, one above what `ionic/android` builds with. From the root of the repository, with the new data in
place:

```bash
git fetch origin tag archive/native-kotlin-v1
git worktree add ../lbm-native archive/native-kotlin-v1
cp ionic/src/assets/datasets/*.json ../lbm-native/app/src/main/assets/
out="$PWD/ionic/src/app/logic/fixtures"
(cd ../lbm-native && ./gradlew --max-workers=1 :app:testDebugUnitTest -Plbm.exportFixtures="$out" --tests '*GoldenFixtureExportTest')
git status --short ionic/src/app/logic/fixtures   # only the file of the dataset that changed
git worktree remove --force ../lbm-native
```

Commit the changed fixture with the data. Any other changed file is a mistake: do not commit it. Tried on 2026-12-26 with one
added day of 2027: only `calendar-asset-digest.json` changed, and the specs that compare with it passed again.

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
| `music/OneOctaveMarkPerDirectionTest` | — | scans Kotlin code; the TypeScript renderer is the only one. Its scan of the texts is in [The texts](#the-texts-clickup-1amndjntq9k) |
| `music/ModeTest` | `music/modes-and-profiles.fixtures.spec.ts` | keys, numbers, martyriai, folders, tone index |
| `music/BaseShiftRangeTest` | `music/modes-and-profiles.fixtures.spec.ts` | clamp −60 … 60, combined shifts |
| `music/IntonationProfileTest` | `music/modes-and-profiles.fixtures.spec.ts` | constants, wait levels, samples and frames |
| `music/OneToleranceOnEveryScreenTest` | `music/modes-and-profiles.fixtures.spec.ts` | the same constants; the screen scan is Kotlin-only |
| `music/SingleIntonationSourceTest` | — | scans the Kotlin code for copies of the profile |
| `music/SingleTuningSourceTest` | — | scans the Kotlin code for a second `2^(m/72)` |
| `music/ModeLadderTest` | `modes/scales.fixtures.spec.ts` | 125 ladders and the shorter ones |
| `music/NearestRungFirstTest` | `modes/ladder-pitch-mirror.fixtures.spec.ts` | 162 pitches on 16 ladders |
| `music/TimeRulesTest` | `music/rhythm.fixtures.spec.ts` | 2,129 melodies, 1,467 with problems |
| `music/TimeSignIdsTest` | `music/rhythm.fixtures.spec.ts` | the 18 signs, ids and shares; Ionic has 2 more after them (`music/half-rests.spec.ts`) |
| `music/ShownBeats` (helper) | — | reads the beat labels the screens show from `strings.xml`: with i18n (04) |
| — | `music/rhythm.fixtures.spec.ts` | `beatsToString` for −30 … 60 ticks, `millisAt`, `nearest` |
| `modes/EightModeScaleDefinitionsTest` | `modes/scales.fixtures.spec.ts` | the five scales, summaries, references |
| `modes/ModeScaleFrequenciesTest` | `modes/scales.fixtures.spec.ts` | `frequenciesTopToBottom` for all 125 ladders |
| `modes/ApichimaSequenceTest` | `modes/apichima.fixtures.spec.ts` | all 9 απηχήματα at 3 shifts, edge cases |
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
| `calendar/ParsedDatasetCacheTest` | `calendar/parsed-dataset-cache.spec.ts` | parse once per session, a failed parse tried again (09, with the calendar screen) |
| `calendar/CalendarCelebrationsAssetSchemaTest` | `calendar/calendar-asset-schema.spec.ts` | the schema and its validator are in `calendar/calendar-dataset-schema.testing.ts`; every rule rejects a change of the real asset (09) |
| `calendar/ui/CalendarCelebrationContrastTest` | `theme/palette.spec.ts` | ported with the palettes (04) |

Notes:

- The dataset parser matches the native one, which reads the asset with Android's `org.json`. The fixtures come
  from the JVM's `org.json` (`org.json:json`), which differs from Android's on a few malformed inputs (a `null`
  read as text, a duplicate key, text after the JSON). No case uses those; the build-time schema refuses them.
- The month grid, the tone label and the coverage notice are built in `WeeklyModeCalendarActivity`, which has no
  JVM test: their port is `src/app/calendar/calendar-screen.ts` and the calendar page (09), with specs of their own.
- The asset is `src/assets/datasets/calendar_celebrations_v1.json`, and the app reads it in a Web Worker the first
  time a screen asks (`src/app/calendar/calendar-dataset.ts`). `calendar-asset-digest.json` holds its hash: see
  [After new data](#after-new-data).
- Both screens write a month's full name in the genitive beside a day («9 Δεκεμβρίου 2026», ClickUp `1amndjnuyf7`)
  and its short name as it is on its own («7 Ιούν 2026»). Native: `calendar/DayMonthYearFormat.kt`. Ionic:
  `src/app/calendar/calendar-formats.ts`.

## PR 3: theory search

TypeScript in `src/app/logic/search/`, `src/app/logic/notes/` and `src/app/logic/modes/`. The theory pages' texts
are only test inputs here: the exporter reads them from `strings.xml` (both languages, escapes decoded). The pages
themselves come with i18n (04).

| Kotlin test | TypeScript coverage | Notes |
| --- | --- | --- |
| `search/OneSearchNormalizerTest` | `search/search.fixtures.spec.ts` | every BMP character alone (a hash, plus 1,200 Latin and Greek ones listed), 237 texts trimmed and untrimmed; the source scan is Kotlin-only |
| `modes/TheorySearchTest` | `search/search.fixtures.spec.ts` | 67 texts × 139 queries: match and highlight ranges |
| `notes/NotesSearchTest` | `search/search.fixtures.spec.ts` | 69 notes, 141 queries, the title–body seam |
| `modes/TheoryTopicCatalogTest` | `modes/theory-topics.fixtures.spec.ts`, `modes/theory-topic-links.fixtures.spec.ts` | keys, paths (217 cases), the links in 291 texts with each linked page excluded in turn |
| `modes/TheoryTopicFavoritesTest` | `modes/theory-topics.fixtures.spec.ts` | the order for all 32 sets of stars; storing them belongs to the preferences, with the screens |
| — | `modes/theory-topics.fixtures.spec.ts` | the pages menu: its rows built from each language's strings with 4 sets of stars (`EightModesNavigation.buildEntries`, which `entries(context)` now calls), and its filter over 139 queries |
| `modes/ModeTheoryCatalogTest` | `modes/eight-modes.spec.ts` | which string each field of the details card reads, from `modes-theory.json`; what the texts say is held to the 1881 Committee's book in [The texts](#the-texts-clickup-1amndjntq9k) |

Notes:

- `String.toLowerCase` and `normalize('NFD')` follow the Unicode version of the JavaScript engine; the fixtures
  follow the exporting JVM's (JDK 21). The 1,454 BMP code points that JVM does not define are left out of the hash:
  on 36 of them Node already folds case or drops a mark. Lone surrogates are left out too. Android's own runtime
  has yet another Unicode version; none of these characters appears in the app's texts.
- The native search lowercases in the device's locale (`Locale.getDefault()`), JavaScript's `toLowerCase` in
  none. They differ only in Turkish, Azerbaijani and Lithuanian, where native `I` becomes `ı`; the Ionic app
  lowercases the same in every locale. The exporter writes the search fixtures under `Locale.ROOT`, so they are
  the same on every machine.
- The links' patterns are Java regexes. In JavaScript `\s` is written as Java's ASCII class, and `i` also takes
  `İ` and `ı`, as Java's case-insensitive match does.
- `trim()` is Kotlin's, not JavaScript's, in `src/app/logic/text/kotlin-text.ts`: it keeps U+FEFF and drops
  U+001C … U+001F.

## PR 4: practice

TypeScript in `src/app/logic/practice/` and `src/app/logic/learning/`. The `org.json` reads moved from
`calendar/celebrations.ts` to the shared `src/app/logic/json/org-json.ts`.

| Kotlin test | TypeScript coverage | Notes |
| --- | --- | --- |
| `practice/PracticeLogCodecTest` | `practice/practice.fixtures.spec.ts`, `json/org-json.spec.ts` | 20 stored texts (bad dates, negative or text counts, other types, the same day twice, a newer schema) and 3 logs written back |
| `practice/PracticeStreakTest`, `practice/PracticeWeekTest` | `practice/practice.fixtures.spec.ts` | streak, best run and the weekly chart for 103 logs and days, year and February ends included |
| — | `practice/practice.fixtures.spec.ts` | recording a session (minutes 0 … 30), how long a session counts for, and the day it counts for on 5 clocks and time zones |
| `practice/DailySessionTest` | `practice/practice.fixtures.spec.ts` | the plan for every tone and none, with and without a next lesson; every move |
| `practice/PracticeReminderPolicyTest` | `practice/practice.fixtures.spec.ts` | `shouldNotify` and the default time; `nextReminderAt` is not ported (below) |
| `learning/LearningPathTest` | `learning/learning-path.fixtures.spec.ts` | the steps, and the progress for all 512 sets of finished steps, and with ids not in the path |
| `practice/PracticeHistoryTravelsTest` | — | the «Δεδομένα μάθησης» file belongs to the settings |

Notes:

- The stored text must match Android's byte for byte, because the «Δεδομένα μάθησης» file imports it only in
  the form the app writes. The JVM's `org.json:json` keeps no key order of its own, so the spec compares
  `encode` as parsed JSON and checks the key order `PracticeLogCodec.encode` writes, which Android keeps.
- Where the JVM's `org.json:json` (the exporter) and Android's `org.json` differ, `json/org-json.ts` follows
  Android, and `json/org-json.spec.ts` checks it, since no fixture can: a leading byte-order mark is skipped,
  text counts are read with Java's `Double.parseDouble` (`" 3"`, `"+5"`, `"5d"`), and of a key given twice the
  last value wins, as in `JSON.parse` (the JVM library throws instead). Integer literals past 32 bits and
  non-standard JSON (single quotes, comments) are still read differently; the app never writes them.
- Counts add up as Kotlin `Int`s: past 2,147,483,647 they wrap to negative, in the port too (`| 0`).
- `PracticeReminderPolicy.nextReminderAt` schedules Android's WorkManager. The Ionic app schedules the reminder
  with the notifications plugin, so that rule comes with the reminder screen, not here.
- The day a session counts for is `localDateAt(now)`, the device's date in its own time zone (`Intl`), read at
  every call as the native `PracticeCalendar` does.

## PR 5: trainers

TypeScript in `src/app/logic/trainer/`, `src/app/logic/eartrainer/` and `src/app/logic/modes/ison-drone.ts`.
`src/app/audio/yin.ts` now rounds as the native detector does. The new `src/app/logic/json/typed-json.ts` reads and
writes JSON the Android `org.json` way for the stored melody and exercises.

| Kotlin test | TypeScript coverage | Notes |
| --- | --- | --- |
| `trainer/TrainerNoteTest`, `SyllableLineTest`, `TrainerPitchTableTest`, `TrainerPitchMatchTest`, `PitchMatchCarriesItsFrequencyTest` | `trainer/trainer-pitch.fixtures.spec.ts` | 25 syllables and every UTF-16 unit the cleaner reads as a gap; the fixed table and 302 nearest matches |
| `trainer/TrainerScale*Test`, `TrainerModeTest`, `TrainerBaseShiftTest` | `trainer/trainer-pitch.fixtures.spec.ts` | 51 scales (every mode, three shifts, two global shifts): the ladder, every note's pitch, 42 sung pitches each; the shifts it refuses |
| `trainer/MelodySequenceTest`, `TrainerInputRulesTest`, `MelodyTempoTest`, `MelodyTotalIsTheSumOfItsNotesTest`, `MelodyPlaybackPlannerTest`, `SingAlongRoundsTest`, `SingAlongTicksTest`, `SingAlongGuideGainTest`, `TimingRulesHelpTextTest` | `trainer/melody-sequence.fixtures.spec.ts` | 80 seeded melodies: durations, problems, the γοργόν and length rules, normalising, the plan on both tables and four rounds of the loop; the tempo range; length labels |
| `trainer/TrainerMelodyCodecTest`, `TrainerMelodyRefusesRestsTest`, `TrainerMelodyRestoreTest`, `TrainerSyllablesStorageTest` | `trainer/trainer-melody.fixtures.spec.ts` | 74 stored texts and 22 melodies written back, the live shift |
| `trainer/ExerciseBookTest` | `trainer/trainer-melody.fixtures.spec.ts` | 17 stored lists (unreadable entries kept, newer format, a full list), 18 changes in a row |
| `trainer/PitchGreeningEvaluatorTest`, `RhythmTimingEvaluatorTest`, `ComboPitchGateTest`, `WaitMode*Test`, `PracticeCursorTest`, `VoiceTraceTest` | `trainer/evaluators.fixtures.spec.ts` | 40 voice checks, 40 rhythm runs and 30 waiting runs fed seeded frames; 72 target readings; the stars |
| `trainer/SingAlongIsonTest`, `modes/IsonChoicesTest`, `modes/IsonDroneTest` | `trainer/sing-along.fixtures.spec.ts` | the ison of every scale, the picker of every mode on five shifts and two other ladders, the held rung |
| `trainer/YinPitchDetectorTest` | `audio/yin.fixtures.spec.ts` | 23 signals (saw, triangle, square, noise, too short, out of range), three thresholds, bit for bit |
| `eartrainer/EarTrainerQuestionsTest`, `EarTrainerPhraseTest`, `EarTrainerScoresCodecTest` | `eartrainer/ear-trainer.fixtures.spec.ts` | every question each level can draw, the phrase of every mode, 40 answers recorded and 13 stored texts |
| `trainer/TrainerPitchEngine`, `MelodySequencePlayer`, the stores, `EarTrainerLearningDataTest`, `modes/Ison*` services | — | microphone, audio output, preferences and the settings file belong to the screens and the audio plugin |

Notes:

- The stored melody is strict about Java number types: `schemaVersion` must be the `int` 1 (`1.0` and `1e0` are
  refused), and where Kotlin calls `toInt()` a `long` keeps its low 32 bits (`4294967376` is 80 χρόνοι per
  minute) while a `double` saturates. `JSON.parse` cannot tell these apart, so `json/typed-json.ts` reads each
  number as Android's `JSONTokener` types it, keeps an object's keys in their order (`JSON.parse` moves
  integer-like keys first) and writes back as Android does (`\/`, `\u00xx`, `numberToString`). An exercise that
  cannot be read is written back in that form, as Android would. `json/typed-json.spec.ts` checks it.
- The fixtures leave out what the JVM's `org.json:json` reads differently from Android: decimals become
  `BigDecimal` there, a leading byte-order mark is an error there, and huge literals become `BigInteger`.
- A note's length is a Kotlin `Float`, so lengths, the voice trace's x and the volumes go through
  `Math.fround`; YIN subtracts its 32-bit samples and returns its estimate as 32-bit floats too.
- Kotlin's `log2` is `ln(x) / ln 2`, so `moriaFromNi` (`audio/tuning.ts`) computes it that way rather than with
  `Math.log2`: a voice exactly on the edge of a tolerance (2.5000000000000284 μόρια against 2.5) then falls on the
  same side as in the native app.
- Kotlin's `trim()` and `isWhitespace()` take every Unicode space (no-break ones included), unlike Java's
  `String.trim`; exercise names and syllables use that set (`kotlinTrim`). Names compare as Java's
  `equalsIgnoreCase`, one UTF-16 unit at a time.
- `Random` comes in as a function, `nextEarTrainerMode(level, previous, randomInt)`, so the spec picks every
  choice the native draw can make.
- The ear trainer's scores are read with `json/org-json.ts`, as the practice log is; counts past 32 bits are
  still read differently there, and no stored score has them.

## 08: the voice range (ClickUp 1amndjntq9c)

Subtask 08 ports one more piece of pure logic: «Βρες τη φωνή σου». The TypeScript is in `src/app/logic/voice/`,
and its fixture is `voice-range.json`, written by `fixtures/VoiceFixtures.kt`.

| Kotlin test | TypeScript coverage | Notes |
| --- | --- | --- |
| `voice/VoiceRangeAdvisorTest` | `voice/voice-range.fixtures.spec.ts` | the constants and the average ison base (27.75); the whole advice for 521 ranges (every pair of 11 pitches, from the edges of what can be heard to the middle, and 400 seeded ranges), with all 73 shifts; 80 seeded runs of detections for the held note |
| `voice/VoiceRangeStepsTest` | `voice/voice-range.fixtures.spec.ts` | 40 seeded walks of taps and detections (3,499 states, with every step, and steps that hear past the last 80); a state that does not change stays the same object |
| `voice/GlobalShiftLaddersTest` | `trainer/trainer-pitch.fixtures.spec.ts` for the Trainer | `combinedBaseShift` is ported; the other screens that add the global shift are checked with each screen |

Notes:

- Java's `Math.round`, Kotlin's `roundToInt` and JavaScript's `Math.round` all round a half up, towards +∞. No
  fixture range lands exactly on a half, as a sung median practically never does, so the fixtures do not prove
  that rule; the code relies on it.
- `Math.round` gives -0 just under 0, where Kotlin's `Int` gives 0: the advisor turns it into 0, and a spec checks
  that case, since the fixture comparison cannot tell -0 from 0.

## 09: the Anastasimatarion (ClickUp 1amndjntq9d)

Subtask 09 ports the Anastasimatarion's logic with its page. The TypeScript is in `src/app/logic/anastasimatarion/`,
and its fixtures are `anastasimatarion-catalog.json`, `anastasimatarion-parser.json`,
`anastasimatarion-week-mode.json` and `anastasimatarion-rules.json`, written by `fixtures/AnastasimatarionFixtures.kt`.

| Kotlin test | TypeScript coverage | Notes |
| --- | --- | --- |
| `anastasimatarion/AnastasimatarionCatalogTest` | `anastasimatarion/catalog.spec.ts`, `anastasimatarion/anastasimatarion.fixtures.spec.ts` | the shipped catalog as the native parser reads it: every hymn's code, incipit, note, note label and folder, each label's string, `find` for every two-digit code; 15 small documents read or refused alike |
| `anastasimatarion/AnastasimatarionAssetSchemaTest` | `anastasimatarion/anastasimatarion-asset-schema.spec.ts` | no source or URL in the asset; every rule rejects a change of the real asset |
| `anastasimatarion/AnastasimatarionCodeLockTest` | `anastasimatarion/anastasimatarion-code-lock.spec.ts` | the asset against `scripts/anastasimatarion-codes.lock.json`, message for message; every rule rejects a change of the real files |
| `anastasimatarion/AnastasimatarionWeekModeTest`, `AnastasimatarionCurrentModeTest`, `AnastasimatarionRequestedModeTest`, `AnastasimatarionFollowsModeTest` | `anastasimatarion/week-mode.spec.ts`, `anastasimatarion/anastasimatarion.fixtures.spec.ts` | the published charts of the native tests; the week's mode and the opening mode with its badge at four times of every day of 2020 … 2035; 64 saved × requested keys; the «Δείχνει» rule for every mode |
| `anastasimatarion/AnastasimatarionGeneratorModesTest` | `anastasimatarion/catalog.spec.ts` | the generator's list of modes against the app's |
| `anastasimatarion/HymnFoldersTest`, `StoredModeFolderNamesTest` | `anastasimatarion/hymn-folders.spec.ts`, `anastasimatarion/anastasimatarion.fixtures.spec.ts` | 182 names through `sanitize` (every ASCII and C1 character, Unicode spaces, the 60-unit cut); 64 folder names × codes; the saving folder of 12 folder lists; the mode folders byte for byte |

Notes:

- The asset is `src/assets/datasets/anastasimatarion_v1.json`, beside the εορτολόγιο. The schema and lock checks run
  with the unit tests, so `verify:local` runs them. After a change of the hymns: [After new data](#after-new-data).
- On the JVM, which writes the fixtures, `\p{Cntrl}` and `\s` are ASCII only, and Kotlin's `trim` takes Unicode spaces
  too: `sanitizeFolderName` follows both, and the fixture's Unicode spaces and C1 controls prove it. On an Android
  device the same classes take Unicode (checked on API 35); the catalog's tests keep every incipit free of the
  characters where the two differ, so every hymn's folder has the same name in both apps.
- A hymn's recordings (`hymnFolderContents`) have no fixture: the native `HymnRecordingsRepository` reads them through
  Android's document provider and has no test. They are the rules of `HymnFolders`, which the fixture covers, over the
  recordings index in the order the folder lists its entries.
- The parser throws where the native `getString` reads a number or a boolean as text; the catalog's tests keep every
  key, code and incipit text.
- The native page lists the mode's folders through the document provider on every return and every change of mode. The
  page here counts from the recordings index at once (`HymnRecordings`, `recordingCounts`): the files directly in
  each folder of a hymn, as the native listing. When the page opens, on every return to it or to the app, and when a
  recording's saving ends while it is shown, it scans the folder again, and counts again when the scan ends.
- The iPhone's file system keeps an accent apart from its letter (NFD). `recordingCounts` composes each path (NFC)
  before it compares it with the Greek folder names.

## The recordings manager (ClickUp 1amndjnuzj0)

- «Διαχείριση ηχογραφήσεων» searches and sorts names with `normalizeSearchText`, so without accents, and so does the
  search of its move dialog. The native manager only lower-cases, and finds «Πάσχα» only when the accent is typed.
- On the iPhone the recordings index (`indexRowsOf`) and the list of my recordings (`entryOf`) keep names and paths
  composed (`keptName`), since its folder gives each accent apart from its letter. On Android they stay as listed.

## The texts (ClickUp 1amndjntq9k)

A text changes in `src/app/i18n/strings/el.json` and `en.json`, in the same place of both. The native tests that read
`strings.xml` are ported to read these files. They hold the cards of the eight ήχοι and the diatonic tones to the book of
the 1881 Committee, and the φθόγγοι and the numbers of the English theory to the Greek. The rest of the prose, as on the
theory pages, no test reads against the book: whoever changes it does.

| Kotlin test | TypeScript coverage | Notes |
| --- | --- | --- |
| `StringsParityTest` | `i18n/strings.spec.ts` | the same keys, the same placeholders, in every plural too |
| `music/OneOctaveMarkPerDirectionTest` (its texts) | `i18n/strings.spec.ts` | no foreign mark after a φθόγγος |
| `summary_theory/ui/OneNamePerSignTest`, `OneNeumeTableTest` (its names) | `logic/theory/sign-names.spec.ts` | the 28 decided names in both languages, one string for each |
| `trainer/TimingRulesHelpTextTest` | `logic/trainer/timing-rules-texts.spec.ts` | the three sentences type no number of their own |
| `modes/ModeTheoryCatalogTest`, `TheoryTopicCatalogTest` (their texts) | `logic/modes/theory-texts.spec.ts` | the tables of the book, with their paragraphs; the English in the order of the Greek |
| `modes/ApichimaSequenceTest`, `ui/ApichimaInEveryLanguageTest`, `IsonChoicesTest` (their texts) | `logic/modes/apichima-texts.spec.ts` | the απηχήματα of both languages on the ladder; the ison's δεσπόζοντες as the texts list them |

The test of `ModeTheoryCatalogTest` that every φθορά fits the box it is drawn in measures the font with `java.awt`. Here
`e2e/home.spec.ts` does it, in the browser, on the page «Φθορές», which has all thirteen (ClickUp 1amndjnwyan).
