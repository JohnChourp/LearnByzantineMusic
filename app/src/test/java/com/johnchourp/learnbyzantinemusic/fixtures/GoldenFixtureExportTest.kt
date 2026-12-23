package com.johnchourp.learnbyzantinemusic.fixtures

import com.johnchourp.learnbyzantinemusic.R
import com.johnchourp.learnbyzantinemusic.modes.ApichimaSequence
import com.johnchourp.learnbyzantinemusic.modes.EightModeScaleDefinitions
import com.johnchourp.learnbyzantinemusic.modes.LadderPitchMirror
import com.johnchourp.learnbyzantinemusic.modes.ModeLadders
import com.johnchourp.learnbyzantinemusic.modes.ModeScaleDefinition
import com.johnchourp.learnbyzantinemusic.modes.ModeScaleFrequencies
import com.johnchourp.learnbyzantinemusic.modes.ModeTheoryCatalog
import com.johnchourp.learnbyzantinemusic.music.BaseShift
import com.johnchourp.learnbyzantinemusic.music.Beats
import com.johnchourp.learnbyzantinemusic.music.ByzantineRhythmMapper
import com.johnchourp.learnbyzantinemusic.music.ByzantineTuning
import com.johnchourp.learnbyzantinemusic.music.IntonationProfile
import com.johnchourp.learnbyzantinemusic.music.Mode
import com.johnchourp.learnbyzantinemusic.music.ModeLadder
import com.johnchourp.learnbyzantinemusic.music.Moria
import com.johnchourp.learnbyzantinemusic.music.Phthong
import com.johnchourp.learnbyzantinemusic.music.PhthongName
import com.johnchourp.learnbyzantinemusic.music.RhythmNote
import com.johnchourp.learnbyzantinemusic.music.RhythmTimeline
import com.johnchourp.learnbyzantinemusic.music.TimeSign
import org.junit.Assume.assumeTrue
import org.junit.Test
import java.io.File
import java.util.Locale

/**
 * Writes the golden fixtures the Ionic port is tested against (ClickUp `1amndjntq97`): every value in
 * them comes from the Kotlin code here, and the TypeScript tests demand exact equality with it.
 *
 * It runs only when Gradle passes `-Plbm.exportFixtures=<dir>` (see `app/build.gradle.kts`); otherwise
 * it skips itself, so an ordinary test run writes nothing. Inputs are generated (ranges, every sign,
 * every mode) or read from the app's own resources, never typed in from the TypeScript side.
 */
class GoldenFixtureExportTest {
    private val outputDir: File? = System.getProperty(PROPERTY)?.let(::File)

    @Test
    fun exportsTheMusicAndScaleFixtures() {
        assumeTrue("set -P$PROPERTY=<dir> to export the fixtures", outputDir != null)
        val dir = outputDir!!
        dir.mkdirs()
        write(dir, "music-tuning.json", tuning())
        write(dir, "music-phthong.json", phthongs())
        write(dir, "music-modes.json", modesAndProfiles())
        write(dir, "music-rhythm.json", rhythm())
        write(dir, "modes-scales.json", scales())
        write(dir, "modes-apichima.json", apichimata())
        write(dir, "modes-theory.json", modeTheory())
        write(dir, "modes-pitch-mirror.json", pitchMirror())
    }

    @Test
    fun exportsTheCalendarFixtures() {
        assumeTrue("set -P$PROPERTY=<dir> to export the fixtures", outputDir != null)
        val dir = outputDir!!
        dir.mkdirs()
        write(dir, "calendar-pascha.json", CalendarFixtures.pascha())
        write(dir, "calendar-tone.json", CalendarFixtures.tones())
        write(dir, "calendar-announcement.json", CalendarFixtures.announcements())
        write(dir, "calendar-opening.json", CalendarFixtures.opening())
        write(dir, "calendar-dataset.json", CalendarFixtures.dataset())
        write(dir, "calendar-asset-digest.json", CalendarFixtures.assetDigest())
    }

    @Test
    fun exportsTheSearchFixtures() {
        assumeTrue("set -P$PROPERTY=<dir> to export the fixtures", outputDir != null)
        val dir = outputDir!!
        dir.mkdirs()
        // SearchNormalizer lowercases in the default locale; Locale.ROOT is what JavaScript's toLowerCase does,
        // and it keeps the fixtures the same on every machine (a Turkish default would turn `I` into `ı`).
        val defaultLocale = Locale.getDefault()
        Locale.setDefault(Locale.ROOT)
        try {
            write(dir, "search-normalizer.json", SearchFixtures.normalizer())
            write(dir, "search-theory.json", SearchFixtures.theorySearch())
            write(dir, "search-notes.json", SearchFixtures.notes())
            write(dir, "search-navigation.json", SearchFixtures.navigation())
            write(dir, "search-links.json", SearchFixtures.links())
            write(dir, "search-menu-entries.json", SearchFixtures.menuEntries())
        } finally {
            Locale.setDefault(defaultLocale)
        }
    }

    @Test
    fun exportsThePracticeFixtures() {
        assumeTrue("set -P$PROPERTY=<dir> to export the fixtures", outputDir != null)
        val dir = outputDir!!
        dir.mkdirs()
        write(dir, "practice-log.json", PracticeFixtures.log())
        write(dir, "practice-codec.json", PracticeFixtures.codec())
        write(dir, "practice-summary.json", PracticeFixtures.summaries())
        write(dir, "practice-completion.json", PracticeFixtures.completions())
        write(dir, "practice-reminder.json", PracticeFixtures.reminder())
        write(dir, "practice-daily-session.json", PracticeFixtures.dailySession())
        write(dir, "learning-path.json", PracticeFixtures.learningPath())
    }

    @Test
    fun exportsTheTrainerFixtures() {
        assumeTrue("set -P$PROPERTY=<dir> to export the fixtures", outputDir != null)
        val dir = outputDir!!
        dir.mkdirs()
        write(dir, "trainer-notes.json", TrainerFixtures.notes())
        write(dir, "trainer-scale.json", TrainerFixtures.scale())
        write(dir, "trainer-sequence.json", TrainerFixtures.sequence())
        write(dir, "trainer-codec.json", TrainerFixtures.codec())
        write(dir, "trainer-exercises.json", TrainerFixtures.exercises())
        write(dir, "trainer-evaluators.json", TrainerFixtures.evaluators())
        write(dir, "trainer-sing-along.json", TrainerFixtures.singAlong())
        write(dir, "trainer-yin.json", TrainerFixtures.yin())
        write(dir, "eartrainer.json", TrainerFixtures.earTrainer())
    }

    @Test
    fun exportsTheVoiceFixtures() {
        assumeTrue("set -P$PROPERTY=<dir> to export the fixtures", outputDir != null)
        val dir = outputDir!!
        dir.mkdirs()
        write(dir, "voice-range.json", VoiceFixtures.range())
    }

    @Test
    fun exportsTheRecordingsFixtures() {
        assumeTrue("set -P$PROPERTY=<dir> to export the fixtures", outputDir != null)
        val dir = outputDir!!
        dir.mkdirs()
        write(dir, "recordings-formats.json", RecordingsFixtures.formats())
        write(dir, "recordings-files.json", RecordingsFixtures.files())
        write(dir, "recordings-player.json", RecordingsFixtures.player())
        write(dir, "recordings-analysis.json", RecordingsFixtures.analysis())
    }

    @Test
    fun exportsTheAnastasimatarionFixtures() {
        assumeTrue("set -P$PROPERTY=<dir> to export the fixtures", outputDir != null)
        val dir = outputDir!!
        dir.mkdirs()
        write(dir, "anastasimatarion-catalog.json", AnastasimatarionFixtures.catalog())
        write(dir, "anastasimatarion-parser.json", AnastasimatarionFixtures.parser())
        write(dir, "anastasimatarion-week-mode.json", AnastasimatarionFixtures.weekModes())
        write(dir, "anastasimatarion-rules.json", AnastasimatarionFixtures.rules())
    }

    private fun write(dir: File, name: String, value: Any) {
        File(dir, name).writeText(FixtureJson.write(mapOf("source" to SOURCE, "data" to value)), Charsets.UTF_8)
    }

    // ── music ────────────────────────────────────────────────────────────────

    private fun tuning(): Map<String, Any> {
        val wholeMoria = (-216..216).toList()
        val fractionalMoria = (-144..144).map { it / 4.0 }
        val frequencies = (0 until 200).map { 40.0 * Math.pow(1.02, it.toDouble()) }
        return linkedMapOf(
            "constants" to linkedMapOf(
                "NI_BASE_HZ" to ByzantineTuning.NI_BASE_HZ,
                "MORIA_PER_OCTAVE" to ByzantineTuning.MORIA_PER_OCTAVE,
                "CENTS_PER_OCTAVE" to ByzantineTuning.CENTS_PER_OCTAVE,
            ),
            "frequencyHzWhole" to wholeMoria.map { listOf(it, ByzantineTuning.frequencyHz(it)) },
            "frequencyHzFractional" to fractionalMoria.map { listOf(it, ByzantineTuning.frequencyHz(it)) },
            "ratioForMoria" to fractionalMoria.map { listOf(it, ByzantineTuning.ratioForMoria(it)) },
            "moriaFromNi" to frequencies.map { listOf(it, ByzantineTuning.moriaFromNi(it)) },
            "moriaToCents" to fractionalMoria.map { listOf(it, ByzantineTuning.moriaToCents(it)) },
        )
    }

    private fun phthongs(): Map<String, Any> {
        val octaves = -3..3
        val all = octaves.flatMap { octave -> PhthongName.entries.map { Phthong(it, octave) } }
        val parseInputs = all.map { it.label } + all.map { " ${it.label} " } + listOf(
            "", " ", "Πα,΄", "Πα΄,", "xΠα", "Πα x", "Ni", "Πα΄΄΄΄", "Νη,,,,", ",Πα", "΄Πα", "Πα ΄", "ΠΑ", "Ζω΄,",
        )
        return linkedMapOf(
            "names" to PhthongName.entries.map {
                linkedMapOf("name" to it.name, "displayName" to it.displayName, "sourceLetter" to it.sourceLetter.toString())
            },
            "labels" to all.map { linkedMapOf("name" to it.name.name, "octave" to it.octave, "label" to it.label) },
            "parse" to parseInputs.map { input ->
                val parsed = Phthong.parse(input)
                listOf(input, parsed?.let { linkedMapOf("name" to it.name.name, "octave" to it.octave) })
            },
            "next" to all.map { listOf(it.label, it.next().label) },
            "sorted" to all.shuffled(java.util.Random(72)).let { shuffled ->
                linkedMapOf("input" to shuffled.map { it.label }, "sorted" to shuffled.sorted().map { it.label })
            },
        )
    }

    private fun modesAndProfiles(): Map<String, Any> = linkedMapOf(
        "modes" to Mode.entries.map {
            linkedMapOf(
                "name" to it.name,
                "key" to it.key,
                "number" to it.number,
                "openings" to it.openings.map { opening -> opening.name },
                "anastasimatarionFolder" to it.anastasimatarionFolder,
                "genus" to it.scale.genus.name,
            )
        },
        "fromKey" to (Mode.entries.map { it.key } + listOf("", "First", "ninth", " first")).map {
            listOf(it, Mode.fromKey(it)?.name)
        },
        "ofToneIndex" to (0..7).map { listOf(it, Mode.ofToneIndex(it).name) },
        "baseShift" to linkedMapOf(
            "MIN_MORIA" to BaseShift.MIN_MORIA,
            "MAX_MORIA" to BaseShift.MAX_MORIA,
            "DEFAULT_MORIA" to BaseShift.DEFAULT_MORIA,
            "clamp" to (-60..60).map { listOf(it, BaseShift.clamp(it)) },
            "combined" to (-40..40 step 8).flatMap { mode ->
                (-40..40 step 8).map { global -> listOf(mode, global, BaseShift.combined(mode, global)) }
            },
        ),
        "intonation" to linkedMapOf(
            "constants" to linkedMapOf(
                "IN_TUNE_MORIA" to IntonationProfile.IN_TUNE_MORIA,
                "SILENCE_RMS" to IntonationProfile.SILENCE_RMS,
                "WINDOW_MS" to IntonationProfile.WINDOW_MS,
                "LIVE_HOP_MS" to IntonationProfile.LIVE_HOP_MS,
                "OFFLINE_HOP_MS" to IntonationProfile.OFFLINE_HOP_MS,
                "LIVE_MIN_STABLE_MS" to IntonationProfile.LIVE_MIN_STABLE_MS,
                "OFFLINE_MIN_NOTE_MS" to IntonationProfile.OFFLINE_MIN_NOTE_MS,
                "OFFLINE_MAX_GAP_MS" to IntonationProfile.OFFLINE_MAX_GAP_MS,
                "OFFLINE_STEADY_MS" to IntonationProfile.OFFLINE_STEADY_MS,
                "WAIT_HOLD_MS" to IntonationProfile.WAIT_HOLD_MS,
                "WAIT_TOLERANCES_MORIA" to IntonationProfile.WAIT_TOLERANCES_MORIA,
            ),
            "waitTolerance" to (-2..5).map { listOf(it, IntonationProfile.waitTolerance(it)) },
            "nextWaitLevel" to (-2..5).flatMap { level ->
                listOf(true, false).map { listOf(level, it, IntonationProfile.nextWaitLevel(level, it)) }
            },
            "isInTune" to (-40..40).map { it / 10.0 }.flatMap { deviation ->
                listOf(3.0, 2.5, 2.0).map { listOf(deviation, it, IntonationProfile.isInTune(deviation, it)) }
            },
            "samplesIn" to listOf(0.0, 1.0, 23.22, 46.44, 93.0, 116.0, 139.0, 300.0, 0.5).flatMap { ms ->
                listOf(8_000, 22_050, 44_100, 48_000).map { listOf(ms, it, IntonationProfile.samplesIn(ms, it)) }
            },
            "framesIn" to listOf(0.0, 46.0, 93.0, 116.0, 139.0, 300.0, 1000.0).flatMap { ms ->
                listOf(23.22, 46.44).map { listOf(ms, it, IntonationProfile.framesIn(ms, it)) }
            },
        ),
    )

    private fun rhythm(): Map<String, Any> {
        val signs = TimeSign.entries
        val choices: List<TimeSign?> = listOf(null) + signs
        // Every sign in every position of one and two notes; in three notes every sign in the middle, with
        // a typical set around it (none, a length, each divider family, a rest), to keep the file small.
        val around: List<TimeSign?> = listOf(null, TimeSign.KLASMA, TimeSign.DIPLI, TimeSign.GORGON, TimeSign.ARGON, TimeSign.VAREIA_APLI)
        val cases = mutableListOf<List<RhythmNote>>()
        choices.forEach { cases += listOf(RhythmNote(setOfNotNull(it))) }
        choices.forEach { a -> choices.forEach { b -> cases += listOf(RhythmNote(setOfNotNull(a)), RhythmNote(setOfNotNull(b))) } }
        around.forEach { a ->
            choices.forEach { b ->
                around.forEach { c ->
                    cases += listOf(RhythmNote(setOfNotNull(a)), RhythmNote(setOfNotNull(b)), RhythmNote(setOfNotNull(c)))
                }
            }
        }
        val bases = listOf(Beats.of(1, 2), Beats.ONE, Beats.whole(2))
        for (a in bases) for (b in bases) {
            if (a == Beats.ONE && b == Beats.ONE) continue
            around.forEach { first ->
                choices.forEach { second ->
                    cases += listOf(RhythmNote(setOfNotNull(first), a), RhythmNote(setOfNotNull(second), b))
                }
            }
        }
        signs.forEachIndexed { i, one ->
            signs.drop(i + 1).forEach { two -> cases += listOf(RhythmNote(), RhythmNote(setOf(one, two)), RhythmNote()) }
        }
        val valid = cases.filter { ByzantineRhythmMapper.problems(it).isEmpty() }
        return linkedMapOf(
            "ticksPerBeat" to Beats.TICKS_PER_BEAT,
            "signs" to signs.map {
                linkedMapOf(
                    "name" to it.name,
                    "id" to it.id,
                    "addsBeats" to it.addsBeats,
                    "shares" to it.shares.map { share -> share.ticks },
                    "firstShareOffset" to it.firstShareOffset,
                    "restBeats" to it.restBeats,
                    "isDivider" to it.isDivider,
                    "isRest" to it.isRest,
                    "notesBefore" to it.notesBefore,
                    "notesAfter" to it.notesAfter,
                )
            },
            "beatsToString" to (-30..60).map { listOf(it, Beats(it).toString()) },
            "beatsMillisAt" to (-12..60 step 3).flatMap { ticks ->
                listOf(-5, 0, 1, 37, 60, 110, 160, 240).map { listOf(ticks, it, Beats(ticks).millisAt(it)) }
            },
            "beatsNearest" to (-40..120).map { (it / 13.0f) }.map { listOf(it.toDouble(), Beats.nearest(it).ticks) },
            "cases" to cases.map { notes ->
                linkedMapOf(
                    "notes" to notes.map { note -> listOf(note.signs.sortedBy { it.ordinal }.map { it.name }, note.base.ticks) },
                    "durations" to ByzantineRhythmMapper.durations(notes).map { it.ticks },
                    "problems" to ByzantineRhythmMapper.problems(notes).map {
                        listOf(it.noteIndex, it.sign.name, it.reason.name)
                    },
                    "total" to ByzantineRhythmMapper.total(notes).ticks,
                )
            },
            "timelines" to valid.filterIndexed { index, _ -> index % 7 == 0 }.flatMap { notes ->
                val pitches = notes.mapIndexed { i, note -> if (note.isRest) null else 220.0 + 10.0 * i }
                listOf(60, 110).map { bpm ->
                    linkedMapOf(
                        "notes" to notes.map { note -> listOf(note.signs.sortedBy { it.ordinal }.map { it.name }, note.base.ticks) },
                        "pitches" to pitches,
                        "bpm" to bpm,
                        "cues" to RhythmTimeline.of(notes, pitches, bpm).map(::cue),
                    )
                }
            },
        )
    }

    private fun cue(cue: RhythmTimeline.Cue): List<Any?> = when (cue) {
        is RhythmTimeline.Sound -> listOf("sound", cue.atMillis, cue.note, cue.frequencyHz)
        is RhythmTimeline.Silence -> listOf("silence", cue.atMillis, cue.note)
        is RhythmTimeline.Click -> listOf("click", cue.atMillis, cue.beat, cue.accented)
        is RhythmTimeline.End -> listOf("end", cue.atMillis)
    }

    // ── modes ────────────────────────────────────────────────────────────────

    private val scalesByName: Map<String, ModeScaleDefinition> = linkedMapOf(
        "DIATONIC" to EightModeScaleDefinitions.DIATONIC,
        "SOFT_CHROMATIC" to EightModeScaleDefinitions.SOFT_CHROMATIC,
        "HARD_CHROMATIC" to EightModeScaleDefinitions.HARD_CHROMATIC,
        "ENHARMONIC" to EightModeScaleDefinitions.ENHARMONIC,
        "ENHARMONIC_VARYS" to EightModeScaleDefinitions.ENHARMONIC_VARYS,
    )

    private fun ladder(ladder: ModeLadder): List<List<Any>> =
        ladder.steps.map { listOf(it.phthong.label, it.moriaFromNi.value, it.frequencyHz) }

    private fun scales(): Map<String, Any> = linkedMapOf(
        "lowOctave" to EightModeScaleDefinitions.LOW_OCTAVE,
        "octaves" to ModeLadders.OCTAVES,
        "scales" to scalesByName.map { (name, scale) ->
            linkedMapOf(
                "name" to name,
                "genus" to scale.genus.name,
                "base" to scale.base.name,
                "basePhthong" to scale.base.phthong,
                "intervals" to scale.intervals,
                "upperBase" to scale.upperBase,
                "singleOctavePhthongs" to EightModeScaleDefinitions.singleOctavePhthongs(scale.base),
                "intervalSummary" to scale.intervalSummary(),
                "ascendingPhthongs" to (1..3).map { scale.ascendingPhthongs(it) },
                "referenceMoriaFromBottom" to (1..3).map { octaves ->
                    PhthongName.entries.map { name ->
                        val label = Phthong(name).label
                        // Null where the φθόγγος is not on a ladder that short: Kotlin refuses it there.
                        listOf(label, runCatching { scale.referenceMoriaFromBottom(label, octaves) }.getOrNull())
                    }
                },
            )
        },
        "scaleByMode" to EightModeScaleDefinitions.SCALE_BY_MODE.map { (mode, scale) ->
            listOf(mode.key, scalesByName.entries.first { it.value == scale }.key)
        },
        // 4 scales × 25 shifts (−36 … 36, every 3 μόρια): the brief's 100 scale × transposition cases.
        "ladders" to scalesByName.flatMap { (name, scale) ->
            (-36..36 step 3).map { shift ->
                linkedMapOf(
                    "scale" to name,
                    "baseShift" to shift,
                    "steps" to ladder(scale.ladder(octaves = ModeLadders.OCTAVES, baseShift = Moria(shift))),
                    "topToBottom" to ModeScaleFrequencies.topToBottom(
                        scale.repeatedIntervals(ModeLadders.OCTAVES),
                        scale.referenceMoriaFromBottom("Νη", ModeLadders.OCTAVES),
                        shift,
                    ),
                )
            }
        },
        "otherLadders" to scalesByName.flatMap { (name, scale) ->
            listOf(1, 2).flatMap { octaves ->
                listOf(-2, -1, 0).flatMap { lowest ->
                    listOf(Phthong(PhthongName.NI), Phthong(PhthongName.PA), Phthong(PhthongName.DI, lowest + 1)).mapNotNull { ref ->
                        val built = runCatching { scale.ladder(octaves, ref, Moria(7), lowest) }.getOrNull()
                        linkedMapOf(
                            "scale" to name,
                            "octaves" to octaves,
                            "lowestOctave" to lowest,
                            "reference" to ref.label,
                            "steps" to built?.let(::ladder),
                        )
                    }
                }
            }
        },
    )

    /** What the details card of «8 Ήχοι» shows of each ήχος, as the names of the strings it reads. */
    private fun modeTheory(): Map<String, Any> {
        val names = R.string::class.java.fields.associate { it.getInt(null) to it.name }
        fun nameOf(id: Int): String = names.getValue(id)
        return linkedMapOf(
            "modes" to ModeTheoryCatalog.modes.map { theory ->
                linkedMapOf(
                    "mode" to theory.key,
                    "styles" to theory.styleRows.map { row ->
                        listOf(row.styleNameRes, row.systemRes, row.dominantsRes, row.cadencesRes, row.finalCadencesRes)
                            .map(::nameOf)
                    },
                    "modulations" to nameOf(theory.modulationsRes),
                    "attractions" to nameOf(theory.attractionsRes),
                    "phthores" to nameOf(theory.phthoresRes),
                    "phthoraSigns" to theory.phthoraSigns.map { it.codePoint.toString(16) },
                )
            },
        )
    }

    private fun apichimata(): Map<String, Any> {
        val xml = stringsXml()
        val modes = Mode.entries.map { mode ->
            val texts = listOf("mode_apichima_syllables_${mode.key}", "mode_apichima_alternative_syllables_${mode.key}")
                .mapNotNull { name -> stringValue(xml, name)?.let { name to plainResource(name, it) } }
            linkedMapOf(
                "mode" to mode.key,
                "texts" to texts.map { (name, text) ->
                    val steps = ApichimaSequence.parse(text)
                    linkedMapOf(
                        "resource" to name,
                        "text" to text,
                        "steps" to steps.map { listOf(it.syllable, it.phthongLabel) },
                        "frequencies" to listOf(0, 12, -24).map { shift ->
                            listOf(shift, ApichimaSequence.frequencies(steps, ModeLadders.ladder(mode, shift)))
                        },
                    )
                },
            )
        }
        val edgeInputs = listOf(
            "", "-", "Α(Πα)", " Α ( Πα ) - νε(Βου)", "Α()-νε(Βου)", "(Πα)", "Α(Πα΄)-νες(Νη,)", "Α Πα - νε (Κε) x",
            "Α(Πα)(Βου)", "Α(Πα-Βου)", "Α(Πα)--Β(Γα)", "Α(Ζω΄΄)",
            // Java's \s is ASCII only: no-break and other Unicode spaces must split the same way in the port.
            "Α(\u00a0Πα\u00a0)", "Α\u00a0(Πα)", "\u00a0Α(Πα)\u00a0-\u2003νε\u2003(Βου)", "\u00a0(Πα)",
        )
        return linkedMapOf(
            "speeds" to ApichimaSequence.Speed.entries.map { listOf(it.name, it.millisPerStep) },
            "modes" to modes,
            "parse" to edgeInputs.map { input -> listOf(input, ApichimaSequence.parse(input).map { listOf(it.syllable, it.phthongLabel) }) },
            "playable" to listOf(
                listOf("Α(Πα)-νε(Βου)", "A(Pa)-ne(Vou)"),
                listOf("Α(Πα)-νε(Βου)", "A(Pa)"),
                listOf("Α(Πα)", "Β(Κε)"),
                listOf("", ""),
            ).map { (greek, shown) ->
                listOf(greek, shown, ApichimaSequence.playable(greek, shown).map { listOf(it.syllable, it.phthongLabel) })
            },
        )
    }

    private fun pitchMirror(): Map<String, Any> {
        val frequencies = listOf(0.0, -1.0) + (0 until 160).map { 50.0 * Math.pow(1.025, it.toDouble()) }
        return linkedMapOf(
            "modes" to Mode.entries.flatMap { mode ->
                listOf(0, 18).map { shift ->
                    linkedMapOf(
                        "mode" to mode.key,
                        "baseShift" to shift,
                        "readings" to frequencies.map { hz ->
                            val reading = LadderPitchMirror.read(ModeLadders.ladder(mode, shift), hz)
                            listOf(hz, reading?.label, reading?.deviationMoria, reading?.isInTune())
                        },
                    )
                }
            },
        )
    }

    /**
     * The text as Android hands it to the app. The regex reads the raw XML, so an entity (`&amp;`) or an
     * Android escape (`\'`, `\n`) would reach the fixture still escaped; none is used today, and the
     * export stops rather than prove the port against text the app never sees.
     */
    private fun plainResource(name: String, raw: String): String {
        require(!raw.contains('&') && !raw.contains('\\')) {
            "$name has an XML entity or an Android escape; unescape it in the exporter before exporting: $raw"
        }
        return raw
    }

    private fun stringsXml(): String =
        listOf(File("app/src/main/res/values/strings.xml"), File("src/main/res/values/strings.xml"))
            .firstOrNull { it.exists() }
            ?.readText()
            ?: error("strings.xml not found from ${File("").absolutePath}")

    private fun stringValue(xml: String, name: String): String? =
        Regex("""<string name="$name">(.*?)</string>""", RegexOption.DOT_MATCHES_ALL).find(xml)?.groupValues?.get(1)

    private companion object {
        const val PROPERTY = "lbm.exportFixtures"
        const val SOURCE = "GoldenFixtureExportTest (Kotlin); regenerate, never edit by hand"
    }
}
