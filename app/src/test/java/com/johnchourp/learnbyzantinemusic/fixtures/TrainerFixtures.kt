package com.johnchourp.learnbyzantinemusic.fixtures

import com.johnchourp.learnbyzantinemusic.eartrainer.EarTrainerLevel
import com.johnchourp.learnbyzantinemusic.eartrainer.EarTrainerPhrase
import com.johnchourp.learnbyzantinemusic.eartrainer.EarTrainerQuestions
import com.johnchourp.learnbyzantinemusic.eartrainer.EarTrainerScores
import com.johnchourp.learnbyzantinemusic.eartrainer.EarTrainerScoresCodec
import com.johnchourp.learnbyzantinemusic.modes.EightModeScaleDefinitions
import com.johnchourp.learnbyzantinemusic.modes.IsonDrone
import com.johnchourp.learnbyzantinemusic.modes.ModeLadders
import com.johnchourp.learnbyzantinemusic.music.BaseShift
import com.johnchourp.learnbyzantinemusic.music.Beats
import com.johnchourp.learnbyzantinemusic.music.Mode
import com.johnchourp.learnbyzantinemusic.music.ModeLadder
import com.johnchourp.learnbyzantinemusic.music.Phthong
import com.johnchourp.learnbyzantinemusic.music.PhthongName
import com.johnchourp.learnbyzantinemusic.music.TimeSign
import com.johnchourp.learnbyzantinemusic.trainer.BeatsLabel
import com.johnchourp.learnbyzantinemusic.trainer.ComboPitchGate
import com.johnchourp.learnbyzantinemusic.trainer.ExerciseBook
import com.johnchourp.learnbyzantinemusic.trainer.ExerciseChange
import com.johnchourp.learnbyzantinemusic.trainer.MelodyPlaybackPlanner
import com.johnchourp.learnbyzantinemusic.trainer.MelodySequence
import com.johnchourp.learnbyzantinemusic.trainer.MelodyTempo
import com.johnchourp.learnbyzantinemusic.trainer.PitchGreeningEvaluator
import com.johnchourp.learnbyzantinemusic.trainer.PitchMatch
import com.johnchourp.learnbyzantinemusic.trainer.PlannedNoteEvent
import com.johnchourp.learnbyzantinemusic.trainer.PracticeCursor
import com.johnchourp.learnbyzantinemusic.trainer.RhythmTimingEvaluator
import com.johnchourp.learnbyzantinemusic.trainer.SingAlong
import com.johnchourp.learnbyzantinemusic.trainer.TargetReading
import com.johnchourp.learnbyzantinemusic.trainer.TimingRulesHelp
import com.johnchourp.learnbyzantinemusic.trainer.TrainerMelody
import com.johnchourp.learnbyzantinemusic.trainer.TrainerMelodyCodec
import com.johnchourp.learnbyzantinemusic.trainer.TrainerNote
import com.johnchourp.learnbyzantinemusic.trainer.TrainerPitchTable
import com.johnchourp.learnbyzantinemusic.trainer.TrainerScale
import com.johnchourp.learnbyzantinemusic.trainer.VoiceTrace
import com.johnchourp.learnbyzantinemusic.trainer.WaitModeEvaluator
import com.johnchourp.learnbyzantinemusic.trainer.WaitModeScore
import com.johnchourp.learnbyzantinemusic.trainer.YinPitchDetector
import com.johnchourp.learnbyzantinemusic.trainer.diatonicMoriaFromNi
import java.util.Random

/**
 * The trainer fixtures (ClickUp `1amndjntq97`, PR 5): the Melody Trainer's notes, scale, sequence and
 * playback plan, its stored melody and exercises, its evaluators, «Ψάλλε μαζί» with the ison, the YIN
 * detector and the ear trainer. Melodies and voice streams are drawn from a seeded [Random], so the same
 * cases come out on every run; each case carries its inputs, so the TypeScript side never draws.
 */
internal object TrainerFixtures {
    private val SUNG_SIGNS = TimeSign.entries.filterNot { it.isRest }
    private val SYLLABLES = listOf("Κυ", "ρι", "ε", " ε λέ ", "σον", "Ἀλ\tλη", "λού ϊ α ")
    private val LENGTHS = floatArrayOf(0.5f, 1f, 1f, 1f, 1.5f, 2f, 3f, 4f, 0.25f, 1.3f)

    // ── shapes ───────────────────────────────────────────────────────────────

    private fun note(note: TrainerNote): List<Any?> = listOf(
        note.phthong.name, note.octaveShift, note.baseDurationBeats.toDouble(), note.signs.map { it.id }.sorted(),
        note.syllable,
    )

    private fun melody(melody: TrainerMelody?): List<Any?>? = melody?.let {
        listOf(it.notes.map(::note), it.bpm, it.scale.mode?.key, it.scale.baseShiftMoria, it.scale.globalShiftMoria)
    }

    private fun step(step: ModeLadder.Step?): List<Any>? =
        step?.let { listOf(it.phthong.name.name, it.phthong.octave, it.moriaFromNi.value, it.frequencyHz) }

    private fun phthong(phthong: Phthong): List<Any> = listOf(phthong.name.name, phthong.octave)

    private fun match(match: PitchMatch?): List<Any>? =
        match?.let { listOf(it.phthong.name, it.deviationMoria, it.frequencyHz, it.deviationCents) }

    private fun randomNotes(random: Random, count: Int): List<TrainerNote> = List(count) {
        val roll = random.nextInt(10)
        val signs = when {
            roll < 3 -> setOf(TimeSign.GORGON)
            roll < 4 -> setOf(TimeSign.KLASMA)
            roll < 5 -> setOf(SUNG_SIGNS[random.nextInt(SUNG_SIGNS.size)])
            roll < 6 -> setOf(TimeSign.GORGON, TimeSign.KLASMA)
            else -> emptySet()
        }
        TrainerNote(
            phthong = PhthongName.entries[random.nextInt(PhthongName.entries.size)],
            octaveShift = random.nextInt(3) - 1,
            baseDurationBeats = LENGTHS[random.nextInt(LENGTHS.size)],
            signs = signs,
            syllable = if (random.nextInt(4) == 0) TrainerNote.cleanSyllable(SYLLABLES[random.nextInt(SYLLABLES.size)]) else null,
        )
    }

    private fun scales(): List<TrainerScale> = buildList {
        for (global in listOf(0, -20, 36)) add(TrainerScale(globalShiftMoria = global))
        for (mode in Mode.entries) for (shift in listOf(-36, 0, 13)) for (global in listOf(0, 30)) add(TrainerScale(mode, shift, global))
    }

    private fun scaleKey(scale: TrainerScale): List<Any?> = listOf(scale.mode?.key, scale.baseShiftMoria, scale.globalShiftMoria)

    // ── notes, pitch table and scale ─────────────────────────────────────────

    fun notes(): Map<String, Any?> {
        val syllables = listOf(
            null, "", "   ", "Κυ", "  Κυ  ", "Κυ ρι", "Κυ \t\n ρι", "α\u0000β", "\u0007", "αβγδεζηθικλμν", "αβγδεζηθικλ μν",
            "αβγδεζηθικλμ ", " λέ ξη　", "a\u0085b", "a​b", "a b", "🎵🎵🎵🎵🎵🎵🎵",
            "Ἀλληλούϊα", "x\u001fy", "x\u007fy", "x\u009fy", "x y", "x y", "x y", "x﻿y",
        )
        // Which UTF-16 code units cleanSyllable reads as a gap (whitespace or control): the rest are kept.
        val gaps = (0..0xFFFF).filter { TrainerNote.cleanSyllable("a${it.toChar()}b") != "a${it.toChar()}b" }
        val frequencies = (0 until 300).map { 40.0 * Math.pow(1.013, it.toDouble()) } + listOf(1e-9, 1e9)
        return linkedMapOf(
            "maxSyllableLength" to TrainerNote.MAX_SYLLABLE_LENGTH,
            "syllables" to syllables.map { listOf(it, TrainerNote.cleanSyllable(it)) },
            "gaps" to gaps,
            "diatonicMoria" to PhthongName.entries.map { listOf(it.name, it.diatonicMoriaFromNi) },
            "frequencies" to PhthongName.entries.flatMap { name ->
                (-2..2).map { octave -> listOf(name.name, octave, TrainerPitchTable.frequencyHz(name, octave), TrainerNote(name, octave).frequencyHz, TrainerNote(name, octave).pitch.label) }
            },
            "nearest" to frequencies.map { listOf(it, match(TrainerPitchTable.nearestPhthong(it))) },
        )
    }

    fun scale(): Map<String, Any?> {
        val invalid = listOf(
            listOf(null, 1, 0), listOf(null, 0, 37), listOf(null, 0, -37), listOf("first", 37, 0), listOf("first", -37, 0),
            listOf("first", 36, 36), listOf(null, 0, 36), listOf("varys", -36, -36),
        ).map { (key, shift, global) ->
            val built = runCatching { TrainerScale(Mode.fromKey(key as String?), shift as Int, global as Int) }
            listOf(key, shift, global, built.getOrNull()?.ladderShiftMoria)
        }
        val sung = (0 until 40).map { 50.0 * Math.pow(1.071, it.toDouble()) } + listOf(1.0, 20_000.0)
        return linkedMapOf(
            "constants" to listOf(TrainerScale.MIN_NOTE_OCTAVE, TrainerScale.MAX_NOTE_OCTAVE, TrainerScale.LOWEST_OCTAVE, TrainerScale.OCTAVES),
            "construct" to invalid,
            "scales" to scales().map { scale ->
                listOf(
                    scaleKey(scale),
                    scale.ladderShiftMoria,
                    scale.definition.genus.name,
                    scale.ladder.steps.map(::step),
                    PhthongName.entries.flatMap { name -> (-1..1).map { scale.frequencyHz(TrainerNote(name, it)) } },
                    sung.map { listOf(it, match(scale.match(it))) },
                )
            },
        )
    }

    // ── sequence, tempo, playback plan ───────────────────────────────────────

    private fun events(events: List<PlannedNoteEvent>): List<List<Any>> =
        events.map { listOf(it.index, it.phthong.name, it.frequencyHz, it.startMillis, it.durationMillis) }

    fun sequence(): Map<String, Any?> {
        val random = Random(51)
        val melodies = List(80) { randomNotes(random, random.nextInt(9)) }
        val bpms = listOf(-5, 0, 1, 29, 30, 31, 60, 80, 97, 133, 239, 240, 241, 1000)
        val beats = listOf(-12, 0, 1, 3, 4, 6, 12, 18, 25, 36, 100, 1201)
        val cases = melodies.mapIndexed { i, notes ->
            val sequence = MelodySequence(notes)
            val tempo = MelodyTempo.of(listOf(30, 60, 80, 97, 133, 240)[i % 6])
            val scale = scales()[i % scales().size]
            linkedMapOf(
                "notes" to notes.map(::note),
                "bpm" to tempo.beatsPerMinute,
                "scale" to scaleKey(scale),
                "durations" to sequence.durations().map { it.ticks },
                "total" to sequence.total().ticks,
                "problems" to sequence.problems().map { listOf(it.noteIndex, it.sign.name, it.reason.name) },
                "isValid" to sequence.isValid,
                "canToggleGorgon" to (-1..notes.size).map { sequence.canToggleGorgon(it) },
                "canChangeLength" to (-1..notes.size).map { sequence.canChangeLength(it) },
                "normalised" to sequence.normalised().notes.map(::note),
                "roundLength" to MelodyPlaybackPlanner.roundLength(sequence).ticks,
                "plan" to events(MelodyPlaybackPlanner.plan(sequence, tempo)),
                "scalePlan" to events(MelodyPlaybackPlanner.plan(sequence, tempo) { scale.frequencyHz(it) }),
                "totalMillis" to MelodyPlaybackPlanner.totalDurationMillis(MelodyPlaybackPlanner.plan(sequence, tempo)),
                "rounds" to listOf(0, 1, 2, 7).map { round ->
                    val planned = MelodyPlaybackPlanner.planRound(sequence, tempo, round) { scale.frequencyHz(it) }
                    listOf(
                        planned.index, planned.startMillis, planned.melodyEndMillis, planned.endMillis, planned.guideGain.toDouble(),
                        events(planned.notes), planned.ticks.map { listOf(it.startMillis, it.downbeat) },
                    )
                },
            )
        }
        return linkedMapOf(
            "limits" to listOf(
                MelodySequence.MIN_LENGTH_BEATS.toDouble(), MelodySequence.MAX_LENGTH_BEATS.toDouble(),
                MelodySequence.LENGTH_STEP_BEATS.toDouble(), MelodySequence.MAX_NOTES,
            ),
            "canAddNote" to listOf(0, 1, 99, 100, 101).map { size -> listOf(size, MelodySequence(List(size) { TrainerNote(PhthongName.NI) }).canAddNote()) },
            "tempo" to listOf(MelodyTempo.MIN_BPM, MelodyTempo.MAX_BPM, MelodyTempo.DEFAULT_BPM),
            "clampBpm" to bpms.map { listOf(it, MelodyTempo.clampBpm(it), MelodyTempo(it).millisPerBeat) },
            "beatsToMillis" to bpms.filter { it > 0 }.flatMap { bpm -> beats.map { listOf(bpm, it, MelodyTempo(bpm).beatsToMillis(Beats(it))) } },
            "guideGain" to (0..5).map { MelodyPlaybackPlanner.guideGain(it).toDouble() },
            "cases" to cases,
            "labels" to (-30..60).map { listOf(it, BeatsLabel.of(Beats(it), ','), BeatsLabel.of(Beats(it), '.')) },
            "timingRules" to listOf(
                TimingRulesHelp.defaultLength.ticks, TimingRulesHelp.gorgonNote.ticks, TimingRulesHelp.gorgonTakes.ticks,
                TimingRulesHelp.klasmaAdds.ticks,
            ),
        )
    }

    // ── the stored melody ────────────────────────────────────────────────────

    private fun notesText(count: Int): String = List(count) { """{"phthong":"PA","octave":0,"length":1}""" }.joinToString(",", "[", "]")

    fun codec(): Map<String, Any?> {
        val texts: List<String?> = listOf(
            null, "", "   ", "nope", "[]", "null", "{}", "[1,2]",
            """{"schemaVersion":1,"bpm":80,"notes":[]}""",
            """  {"schemaVersion":1,"bpm":80,"notes":[]}  """,
            """{"schemaVersion":2,"bpm":80,"notes":[]}""",
            """{"schemaVersion":"1","bpm":80,"notes":[]}""",
            """{"schemaVersion":1.0,"bpm":80,"notes":[]}""",
            """{"schemaVersion":1e0,"bpm":80,"notes":[]}""",
            """{"bpm":80,"notes":[]}""",
            """{"schemaVersion":1,"notes":[]}""",
            """{"schemaVersion":1,"bpm":"80","notes":[]}""",
            """{"schemaVersion":1,"bpm":true,"notes":[]}""",
            """{"schemaVersion":1,"bpm":null,"notes":[]}""",
            """{"schemaVersion":1,"bpm":80.7,"notes":[]}""",
            """{"schemaVersion":1,"bpm":10,"notes":[]}""",
            """{"schemaVersion":1,"bpm":500,"notes":[]}""",
            """{"schemaVersion":1,"bpm":4294967376,"notes":[]}""",
            """{"schemaVersion":1,"bpm":-4294967216,"notes":[]}""",
            """{"schemaVersion":1,"bpm":3000000000,"notes":[]}""",
            """{"schemaVersion":1,"bpm":1e3,"notes":[]}""",
            """{"schemaVersion":1,"bpm":-1e3,"notes":[]}""",
            """{"schemaVersion":1,"bpm":97,"mode":"second","baseShift":-4,"notes":[]}""",
            """{"schemaVersion":1,"bpm":97,"mode":"second","notes":[]}""",
            """{"schemaVersion":1,"bpm":97,"mode":null,"baseShift":-4,"notes":[]}""",
            """{"schemaVersion":1,"bpm":97,"baseShift":10,"notes":[]}""",
            """{"schemaVersion":1,"bpm":97,"mode":7,"notes":[]}""",
            """{"schemaVersion":1,"bpm":97,"mode":"SECOND","notes":[]}""",
            """{"schemaVersion":1,"bpm":97,"mode":"","notes":[]}""",
            """{"schemaVersion":1,"bpm":97,"mode":"varys","baseShift":99,"notes":[]}""",
            """{"schemaVersion":1,"bpm":97,"mode":"varys","baseShift":-99,"notes":[]}""",
            """{"schemaVersion":1,"bpm":97,"mode":"varys","baseShift":"5","notes":[]}""",
            """{"schemaVersion":1,"bpm":97,"mode":"varys","baseShift":4.9,"notes":[]}""",
            """{"schemaVersion":1,"bpm":97,"mode":"varys","baseShift":-4.9,"notes":[]}""",
            """{"schemaVersion":1,"bpm":97,"mode":"varys","baseShift":4294967301,"notes":[]}""",
            """{"schemaVersion":1,"bpm":97,"mode":"plagal_fourth","baseShift":null,"notes":[]}""",
            """{"schemaVersion":1,"bpm":80}""",
            """{"schemaVersion":1,"bpm":80,"notes":{}}""",
            """{"schemaVersion":1,"bpm":80,"notes":null}""",
            """{"schemaVersion":1,"bpm":80,"notes":${notesText(100)}}""",
            """{"schemaVersion":1,"bpm":80,"notes":${notesText(101)}}""",
            """{"schemaVersion":1,"bpm":80,"notes":[1]}""",
            """{"schemaVersion":1,"bpm":80,"notes":[null]}""",
            """{"schemaVersion":1,"bpm":80,"notes":["PA"]}""",
            """{"schemaVersion":1,"bpm":80,"notes":[{"phthong":"pa","octave":0,"length":1}]}""",
            """{"schemaVersion":1,"bpm":80,"notes":[{"octave":0,"length":1}]}""",
            """{"schemaVersion":1,"bpm":80,"notes":[{"phthong":"ZO","length":1}]}""",
            """{"schemaVersion":1,"bpm":80,"notes":[{"phthong":"ZO","octave":5,"length":1},{"phthong":"NI","octave":-9,"length":1}]}""",
            """{"schemaVersion":1,"bpm":80,"notes":[{"phthong":"ZO","octave":"0","length":1}]}""",
            """{"schemaVersion":1,"bpm":80,"notes":[{"phthong":"ZO","octave":0.9,"length":1},{"phthong":"KE","octave":-1.9,"length":1}]}""",
            """{"schemaVersion":1,"bpm":80,"notes":[{"phthong":"ZO","octave":4294967297,"length":1}]}""",
            """{"schemaVersion":1,"bpm":80,"notes":[{"phthong":"DI","octave":0}]}""",
            """{"schemaVersion":1,"bpm":80,"notes":[{"phthong":"DI","octave":0,"length":0},{"phthong":"DI","octave":0,"length":9},{"phthong":"DI","octave":0,"length":1.25},{"phthong":"DI","octave":0,"length":1.3},{"phthong":"DI","octave":0,"length":-2}]}""",
            """{"schemaVersion":1,"bpm":80,"notes":[{"phthong":"DI","octave":0,"length":"1"}]}""",
            """{"schemaVersion":1,"bpm":80,"notes":[{"phthong":"DI","octave":0,"length":1e400}]}""",
            """{"schemaVersion":1,"bpm":80,"notes":[{"phthong":"DI","octave":0,"length":-1e400}]}""",
            """{"schemaVersion":1,"bpm":80,"notes":[{"phthong":"DI","octave":0,"length":1e-400}]}""",
            """{"schemaVersion":1,"bpm":80,"notes":[{"phthong":"NI","octave":0,"length":1},{"phthong":"PA","octave":0,"length":1,"signs":["gorgo"]}]}""",
            """{"schemaVersion":1,"bpm":80,"notes":[{"phthong":"NI","octave":0,"length":1,"signs":["gorgo"]},{"phthong":"PA","octave":0,"length":1,"signs":["fraction","gorgo","gorgo"]}]}""",
            """{"schemaVersion":1,"bpm":80,"notes":[{"phthong":"NI","octave":0,"length":2,"signs":["digorgo"]},{"phthong":"PA","octave":0,"length":1,"signs":["argo"]},{"phthong":"VOU","octave":0,"length":1,"signs":["tripli"]}]}""",
            """{"schemaVersion":1,"bpm":80,"notes":[{"phthong":"NI","octave":0,"length":1,"signs":["vareia_apli"]}]}""",
            """{"schemaVersion":1,"bpm":80,"notes":[{"phthong":"NI","octave":0,"length":1,"signs":["unknown"]}]}""",
            """{"schemaVersion":1,"bpm":80,"notes":[{"phthong":"NI","octave":0,"length":1,"signs":[1]}]}""",
            """{"schemaVersion":1,"bpm":80,"notes":[{"phthong":"NI","octave":0,"length":1,"signs":[null]}]}""",
            """{"schemaVersion":1,"bpm":80,"notes":[{"phthong":"NI","octave":0,"length":1,"signs":"gorgo"}]}""",
            """{"schemaVersion":1,"bpm":80,"notes":[{"phthong":"NI","octave":0,"length":1,"signs":[]}]}""",
            """{"schemaVersion":1,"bpm":80,"notes":[{"phthong":"NI","octave":0,"length":1,"syllable":" Κυ  ρι\n"},{"phthong":"PA","octave":0,"length":1,"syllable":5},{"phthong":"VOU","octave":0,"length":1,"syllable":""},{"phthong":"GA","octave":0,"length":1,"syllable":"αβγδεζηθικλμνξ"}]}""",
            """{"schemaVersion":1,"bpm":80,"notes":[{"phthong":"NI","octave":0,"length":1,"syllable":"\u0007"}],"extra":{"a":[1,2]}}""",
            """{"schemaVersion":1,"bpm":80,"notes":[{"phthong":"NI","octave":0,"length":1}]""",
        )
        val random = Random(52)
        val melodies = listOf(
            TrainerMelody(),
            TrainerMelody(listOf(TrainerNote(PhthongName.PA, syllable = "Κύ"), TrainerNote(PhthongName.VOU, -1, 0.5f, setOf(TimeSign.GORGON, TimeSign.KLASMA), "ρι")), 133, TrainerScale(Mode.SECOND, -4)),
        ) + List(20) { i ->
            TrainerMelody(
                randomNotes(random, random.nextInt(6)),
                MelodyTempo.clampBpm(30 + random.nextInt(211)),
                scales()[(i * 7) % scales().size].let { TrainerScale(it.mode, it.baseShiftMoria) },
            )
        }
        val liveShifts = listOf(null, 0, -7, 36, 99, -99)
        return linkedMapOf(
            "schemaVersion" to TrainerMelodyCodec.SCHEMA_VERSION,
            "decode" to texts.map { listOf(it, melody(TrainerMelodyCodec.decodeString(it))) },
            "encode" to melodies.map { listOf(melody(it), TrainerMelodyCodec.encodeString(it), melody(TrainerMelodyCodec.decodeString(TrainerMelodyCodec.encodeString(it)))) },
            "liveShift" to melodies.take(6).flatMap { m -> liveShifts.map { listOf(melody(m), it, melody(m.withLiveShift(it))) } },
        )
    }

    // ── «Οι ασκήσεις μου» ────────────────────────────────────────────────────

    private fun book(book: ExerciseBook): List<Any?> = listOf(
        book.exercises.map { listOf(it.name, it.savedAtMillis, melody(it.melody)) },
        book.storedCount,
        book.isNewerFormat,
        if (book.isNewerFormat) null else book.encode(),
    )

    private fun change(change: ExerciseChange): String = when (change) {
        is ExerciseChange.Done -> "Done"
        else -> change::class.simpleName!!
    }

    private const val MELODY = """{"schemaVersion":1,"bpm":80,"notes":[{"phthong":"PA","octave":0,"length":1}]}"""

    fun exercises(): Map<String, Any?> {
        val full = List(49) { """{"name":"Άσκηση $it","savedAt":${1_700_000_000_000L + it},"melody":$MELODY}""" } + "7"
        val texts: List<String?> = listOf(
            null, "", "x", "[]", "{}", """{"schemaVersion":1}""", """{"schemaVersion":1,"exercises":{}}""",
            """{"schemaVersion":1,"exercises":[]}""",
            """{"schemaVersion":2,"exercises":[{"name":"α","savedAt":1,"melody":$MELODY}]}""",
            """{"schemaVersion":"1","exercises":[]}""",
            """{"schemaVersion":1,"exercises":[{"name":"Β","savedAt":5,"melody":$MELODY},{"name":"Α","savedAt":5,"melody":$MELODY},{"name":"Γ","savedAt":9,"melody":$MELODY},{"name":"a","savedAt":5,"melody":$MELODY}]}""",
            """{"schemaVersion":1,"exercises":[5,"x",null,[1,{"b":2}],true,1.5,100000000000,{"name":"ok","savedAt":3,"melody":$MELODY}]}""",
            """{"schemaVersion":1,"exercises":[{"name":"  ","savedAt":1,"melody":$MELODY},{"savedAt":1,"melody":$MELODY},{"name":7,"savedAt":1,"melody":$MELODY},{"name":"n","melody":$MELODY},{"name":"n","savedAt":"1","melody":$MELODY},{"name":"n","savedAt":1},{"name":"n","savedAt":1,"melody":{"schemaVersion":2}}]}""",
            """{"schemaVersion":1,"exercises":[{"name":"  Αρχή \n","savedAt":1.7E12,"melody":$MELODY},{"name":"αρχή","savedAt":2,"melody":$MELODY},{"name":"Ήχος","savedAt":3,"melody":$MELODY},{"name":"ήχοσ","savedAt":4,"melody":$MELODY},{"name":"ᾀσμα","savedAt":5,"melody":$MELODY},{"name":"ᾈσμα","savedAt":6,"melody":$MELODY},{"name":"İ","savedAt":7,"melody":$MELODY},{"name":"i","savedAt":8,"melody":$MELODY}]}""",
            """{"schemaVersion":1,"exercises":[{"name":"\"/\\\u0001\t","savedAt":-5,"melody":$MELODY,"tag":"x"}],"other":1}""",
            """{"schemaVersion":1,"exercises":[{"name":"z","savedAt":4294967297,"melody":$MELODY}]}""",
            """{"schemaVersion":1,"exercises":${full.joinToString(",", "[", "]")}}""",
        )
        val base = ExerciseBook.decode(
            """{"schemaVersion":1,"exercises":[{"name":"Αρχή","savedAt":10,"melody":$MELODY},{"name":"Τέλος","savedAt":20,"melody":$MELODY},{"name":"Τέλος","savedAt":30,"melody":$MELODY}]}""",
        )
        val melody = TrainerMelody(listOf(TrainerNote(PhthongName.DI, 1, 2f)), 97, TrainerScale(Mode.THIRD, 6))
        val ops: List<List<Any>> = listOf(
            listOf("find", "  αρχή "), listOf("find", "ΤΈΛΟΣ"), listOf("find", "x"),
            listOf("save", "  Νέα  ", 100L), listOf("save", "νέα", 101L), listOf("save", "   ", 102L), listOf("save", "", 103L),
            listOf("save", "α".repeat(41), 104L), listOf("save", " " + "β".repeat(40) + " ", 105L),
            listOf("rename", "x", "y"), listOf("rename", "νέα", "ΝΈΑ"), listOf("rename", "ΝΈΑ", "αρχή"), listOf("rename", "αρχή", " "),
            listOf("rename", "αρχή", "γ".repeat(41)), listOf("rename", "Αρχή", "  Πρώτη  "),
            listOf("delete", "x"), listOf("delete", " τέλος "), listOf("delete", "τέλος"),
        )
        var current = base
        val steps = ops.map { op ->
            val result: Any? = when (op[0]) {
                "find" -> current.find(op[1] as String)?.name
                "save" -> current.saveAs(op[1] as String, melody, op[2] as Long)
                "rename" -> current.rename(op[1] as String, op[2] as String)
                else -> current.delete(op[1] as String)
            }
            if (result is ExerciseChange.Done) current = result.book
            listOf(op, if (result is ExerciseChange) change(result) else result, book(current))
        }
        val fullBook = ExerciseBook.decode(texts.last())
        val newer = ExerciseBook.decode(texts[8])
        return linkedMapOf(
            "limits" to listOf(ExerciseBook.SCHEMA_VERSION, ExerciseBook.MAX_EXERCISES, ExerciseBook.MAX_NAME_LENGTH),
            "decode" to texts.map { listOf(it, book(ExerciseBook.decode(it)), it?.let(ExerciseBook::normalized)) },
            "melody" to melody(melody),
            "ops" to steps,
            "full" to change(fullBook.saveAs("one more", melody, 1L)),
            "newer" to listOf(
                change(newer.saveAs("b", melody, 1L)), change(newer.rename("α", "b")), change(newer.delete("α")),
            ),
        )
    }

    // ── evaluators ───────────────────────────────────────────────────────────

    private fun greening(random: Random): Map<String, Any?> {
        val targets = List(1 + random.nextInt(7)) { PhthongName.entries[random.nextInt(7)] }
        val minStable = listOf(1, 2, 3, PitchGreeningEvaluator.DEFAULT_MIN_STABLE_FRAMES)[random.nextInt(4)]
        val tolerance = listOf(1.0, 3.0)[random.nextInt(2)]
        val evaluator = PitchGreeningEvaluator(targets, tolerance, minStable)
        val frames = mutableListOf<Any?>()
        while (frames.size < 70) {
            val run = 1 + random.nextInt(5)
            val roll = random.nextInt(10)
            val phthong = when {
                roll < 2 -> null
                roll < 6 -> targets.getOrNull(evaluator.currentTargetIndex + frames.size % 2) ?: targets.first()
                else -> PhthongName.entries[random.nextInt(7)]
            }
            repeat(run) {
                frames.add(if (phthong == null) null else listOf(phthong.name, (random.nextInt(161) - 80) / 10.0))
            }
            if (random.nextInt(25) == 0) frames.add("reset")
        }
        val results = frames.map { frame ->
            if (frame == "reset") {
                evaluator.reset()
                "reset"
            } else {
                val parts = frame as List<*>?
                val match = parts?.let { PitchMatch(PhthongName.valueOf(it[0] as String), it[1] as Double) }
                evaluator.onFrame(match)?.let { listOf(it.targetIndex, it.matched, it.sungPhthong.name) }
            }
        }
        return linkedMapOf(
            "targets" to targets.map { it.name }, "tolerance" to tolerance, "minStableFrames" to minStable,
            "frames" to frames, "results" to results,
            "end" to listOf(evaluator.currentTargetIndex, evaluator.isComplete, evaluator.currentTarget()?.name),
        )
    }

    private fun rhythm(random: Random): Map<String, Any?> {
        val notes = randomNotes(random, 1 + random.nextInt(6)).map { it.copy(signs = emptySet()) }
        val bpm = listOf(60, 80, 120, 200)[random.nextInt(4)]
        val plan = MelodyPlaybackPlanner.plan(MelodySequence(notes), MelodyTempo.of(bpm))
        val requirePitch = random.nextBoolean()
        val segments = plan.mapNotNull { event ->
            if (random.nextInt(8) == 0) return@mapNotNull null
            val phthong = when (random.nextInt(10)) {
                0 -> PhthongName.entries[random.nextInt(7)]
                else -> event.phthong
            }
            Triple(event.startMillis + random.nextInt(601) - 300, event.endMillis + random.nextInt(401) - 300, phthong)
        }
        val evaluator = RhythmTimingEvaluator(plan, requirePitch)
        val end = (plan.last().endMillis + 600)
        val hop = 46L
        val frames = (0..end / hop).map { k ->
            val t = k * hop
            val segment = segments.lastOrNull { t >= it.first && t < it.second }
            val pitch = segment?.third?.takeUnless { random.nextInt(30) == 0 }
            listOf(t, segment != null, pitch?.name)
        }
        val verdicts = frames.map { (t, voiced, pitch) ->
            evaluator.onFrame(t as Long, voiced as Boolean, (pitch as String?)?.let(PhthongName::valueOf))
                ?.let { listOf(it.noteIndex, it.matched, it.onsetErrorMillis, it.durationErrorMillis) }
        }
        val finishAt = end + 10
        val finished = evaluator.finish(finishAt)?.let { listOf(it.noteIndex, it.matched, it.onsetErrorMillis, it.durationErrorMillis) }
        return linkedMapOf(
            "plan" to events(plan), "requirePitch" to requirePitch, "frames" to frames, "verdicts" to verdicts,
            "finishAt" to finishAt, "finish" to finished, "complete" to evaluator.isComplete,
            "active" to (-10L..end step 37L).map { listOf(it, evaluator.activeNoteIndex(it)) },
        )
    }

    private fun waitRun(random: Random): Map<String, Any?> {
        val scale = scales()[random.nextInt(scales().size)]
        val ladder = scale.ladder
        val middle = ladder.steps.size / 2
        val targets = List(random.nextInt(6)) { ladder.steps[middle - 6 + random.nextInt(12)] }
        val tolerance = listOf(3.0, 2.5, 2.0)[random.nextInt(3)]
        val evaluator = WaitModeEvaluator(targets, ladder, tolerance)
        var now = random.nextInt(1000).toLong()
        val frames = mutableListOf<Any>()
        val results = mutableListOf<Any?>()
        while (frames.size < 120) {
            now += 20 + random.nextInt(41)
            if (random.nextInt(40) == 0) {
                frames.add("skip")
                results.add(evaluator.skip())
                continue
            }
            val target = evaluator.currentIndex?.let { targets[it] } ?: targets.firstOrNull() ?: ladder.steps[middle]
            val frequency = when (random.nextInt(10)) {
                0 -> null
                1 -> ladder.steps[random.nextInt(ladder.steps.size)].frequencyHz * Math.pow(2.0, (random.nextInt(9) - 4) / 72.0)
                else -> target.frequencyHz * Math.pow(2.0, (random.nextInt(2) - (if (random.nextInt(4) == 0) 1 else 0)).toDouble()) *
                    Math.pow(2.0, (random.nextInt(81) - 40) / 10.0 / 72.0)
            }
            frames.add(listOf(frequency, now))
            val frame = evaluator.onFrame(frequency, now)
            results.add(
                listOf(
                frame.targetIndex,
                frame.reading?.let { listOf(phthong(it.target.phthong), phthong(it.nearest.phthong), it.offsetMoria) },
                frame.onTarget, frame.heldMillis, frame.advanced,
                ),
            )
        }
        val run = evaluator.result()
        return linkedMapOf(
            "scale" to scaleKey(scale), "targets" to targets.map(::step), "tolerance" to tolerance, "frames" to frames,
            "results" to results,
            "end" to listOf(evaluator.isComplete, evaluator.currentIndex, evaluator.skips, evaluator.cursor.index, evaluator.cursor.round),
            "run" to listOf(run.noteCount, run.skips, run.lockMillis, WaitModeScore.medianLockMillis(run.lockMillis), WaitModeScore.stars(run)),
        )
    }

    fun evaluators(): Map<String, Any?> {
        val random = Random(53)
        val cursorScripts = listOf(0, 1, 3).map { count ->
            var cursor = PracticeCursor.start(count)
            listOf(count) + List(8) {
                cursor = cursor.advance()
                listOf(cursor.index, cursor.round, cursor.current, cursor.isOnLastNote)
            }
        }
        val cursorAt = listOf(listOf(3, 2, 1), listOf(3, 0, 2), listOf(3, 0, 3), listOf(3, -1, 0), listOf(0, 4, 0), listOf(0, 0, 1), listOf(3, 0, -1))
            .map { (count, round, index) -> listOf(count, round, index, runCatching { PracticeCursor.start(count).at(round, index) }.getOrNull()?.let { listOf(it.index, it.round) }) }
        val trace = VoiceTrace()
        val traceSteps = listOf<Pair<Long, Double?>>(0L to 1.0, 100L to null, 1500L to -2.5, 2999L to 0.0, 3000L to 4.0, 3001L to 1.5, 6000L to null, 6001L to 7.0, 5000L to 2.0, 9999L to -1.0)
            .map { (at, offset) ->
                trace.add(at, offset)
                listOf(at, offset, trace.points().map { listOf(it.x.toDouble(), it.offsetMoria) })
            }
        val shortTrace = VoiceTrace(windowMillis = 7)
        val shortSteps = (0L..20L step 3).map { at ->
            shortTrace.add(at, at / 2.0)
            listOf(at, shortTrace.points().map { listOf(it.x.toDouble(), it.offsetMoria) })
        }
        val combo = listOf(null, PitchMatch(PhthongName.PA, 3.0), PitchMatch(PhthongName.PA, -3.0000001), PitchMatch(PhthongName.KE, 0.5), PitchMatch(PhthongName.GA, -2.9))
        val readings = scales().take(12).flatMap { scale ->
            val ladder = scale.ladder
            (0 until 6).map {
                val target = ladder.steps[random.nextInt(ladder.steps.size)]
                val frequency = target.frequencyHz * Math.pow(2.0, (random.nextInt(721) - 360) / 72.0 / 10.0 * 4)
                val reading = TargetReading.of(target, ladder, frequency)
                listOf(scaleKey(scale), step(target), frequency, reading?.let { listOf(step(it.nearest), it.offsetMoria, it.isOnTarget(3.0), it.isOnTarget(1.0)) })
            }
        }
        val medians = listOf(emptyList(), listOf(5L), listOf(4L, 1L), listOf(3L, 1L, 2L), listOf(1L, 2L, 3L, 10L), listOf(3001L, 2999L))
        val starRuns = listOf(
            WaitModeScore.Run(4, 4, emptyList()), WaitModeScore.Run(4, 0, listOf(300L, 400L, 500L, 600L)),
            WaitModeScore.Run(4, 1, listOf(300L, 400L, 500L)), WaitModeScore.Run(4, 2, listOf(300L, 400L)),
            WaitModeScore.Run(4, 0, listOf(3000L, 3001L, 3002L, 2999L)), WaitModeScore.Run(4, 2, listOf(3001L, 9000L)),
            WaitModeScore.Run(8, 2, List(6) { 3500L }), WaitModeScore.Run(0, 0, emptyList()),
        )
        return linkedMapOf(
            "defaults" to listOf(
                PitchGreeningEvaluator.DEFAULT_MIN_STABLE_FRAMES, RhythmTimingEvaluator.DEFAULT_ONSET_TOLERANCE_MILLIS,
                RhythmTimingEvaluator.DEFAULT_DURATION_TOLERANCE_RATIO, RhythmTimingEvaluator.DEFAULT_MIN_DURATION_TOLERANCE_MILLIS,
                RhythmTimingEvaluator.COUNTDOWN_SECONDS, WaitModeScore.SLOW_MEDIAN_MS, VoiceTrace.DEFAULT_WINDOW_MILLIS,
            ),
            "greening" to List(40) { greening(random) },
            "rhythm" to List(40) { rhythm(random) },
            "wait" to List(30) { waitRun(random) },
            "readings" to readings,
            "medians" to medians.map { listOf(it, WaitModeScore.medianLockMillis(it)) },
            "stars" to starRuns.map { listOf(it.noteCount, it.skips, it.lockMillis, WaitModeScore.stars(it)) },
            "cursor" to cursorScripts,
            "cursorAt" to cursorAt,
            "trace" to traceSteps,
            "shortTrace" to shortSteps,
            "combo" to combo.flatMap { m -> listOf(3.0, 0.5).map { listOf(match(m), it, ComboPitchGate.inTunePhthong(m, it)?.name) } },
        )
    }

    // ── «Ψάλλε μαζί» and the ison ────────────────────────────────────────────

    fun singAlong(): Map<String, Any?> {
        val shifts = listOf(-36, -5, 0, 13, 36)
        val smallLadder = EightModeScaleDefinitions.DIATONIC.ladder(octaves = 1, reference = Phthong(PhthongName.PA, 1), lowestOctave = 1)
        val notes = listOf(TrainerNote(PhthongName.KE, 1), TrainerNote(PhthongName.KE, -1, syllable = "λέ"), TrainerNote(PhthongName.NI))
        val volumes = listOf(listOf(1.0, 0.6, 0.6), listOf(0.0, 0.0, 0.0), listOf(1.0001, 0.5, 0.5), listOf(0.5, -0.0001, 0.5), listOf(0.5, 0.5, Double.NaN))
        return linkedMapOf(
            "scales" to scales().map { scale ->
                listOf(scaleKey(scale), phthong(SingAlong.isonPhthong(scale)), SingAlong.isonFrequencyHz(scale))
            },
            "lineLabel" to notes.flatMap { n -> listOf(true, false).map { listOf(note(n), it, SingAlong.lineLabel(n, it)) } },
            "guidePercent" to (0..4).map { SingAlong.guidePercent(it) },
            "volumes" to volumes.map { (m, i, t) ->
                val built = runCatching { SingAlong.Volumes(m.toFloat(), i.toFloat(), t.toFloat()) }.getOrNull()
                listOf(m.takeIf { !it.isNaN() }, i, t.takeIf { !it.isNaN() }, built?.let { listOf(it.melody.toDouble(), it.ison.toDouble(), it.metronome.toDouble()) })
            },
            "defaultVolumes" to SingAlong.Volumes.DEFAULT.let { listOf(it.melody.toDouble(), it.ison.toDouble(), it.metronome.toDouble()) },
            "ison" to Mode.entries.map { mode ->
                linkedMapOf(
                    "mode" to mode.key,
                    "base" to phthong(IsonDrone.base(mode)),
                    "dominants" to IsonDrone.dominants(mode).map(::phthong),
                    "usualDominants" to IsonDrone.usualDominants(mode).map(::phthong),
                    "choices" to shifts.map { shift ->
                        IsonDrone.choices(mode, ModeLadders.ladder(mode, shift))?.let { listOf(phthong(it.base), it.dominants.map(::phthong), it.others.map(::phthong), it.all.map(::phthong)) }
                    },
                    "trainerChoices" to IsonDrone.choices(mode, TrainerScale(mode).ladder)?.let { listOf(it.dominants.map(::phthong), it.others.map(::phthong)) },
                    "smallChoices" to IsonDrone.choices(mode, smallLadder)?.let { listOf(it.dominants.map(::phthong), it.others.map(::phthong)) },
                    "held" to shifts.map { shift ->
                        val choices = listOf(null, Phthong(PhthongName.NI), Phthong(PhthongName.ZO, -1), Phthong(PhthongName.KE, 1), Phthong(PhthongName.NI, 5))
                        choices.map { choice -> step(IsonDrone.held(IsonDrone.Request(mode, shift, choice))) }
                    },
                )
            },
            "labels" to listOf(
                listOf(listOf("Νη΄", "Ζω", "Κε"), listOf(440.0, 400.0, 360.0), "Ζω"),
                listOf(listOf("Νη΄", "Ζω", "Κε"), listOf(440.0, 400.0), "Κε"),
                listOf(listOf("Νη΄", "Ζω", "Κε"), listOf(440.0, 400.0, 360.0), "Πα"),
                listOf(listOf("Κε", "Κε"), listOf(1.0, 2.0), "Κε"),
            ).map { (labels, frequencies, base) ->
                @Suppress("UNCHECKED_CAST")
                listOf(labels, frequencies, base, IsonDrone.baseLabelIndex(labels as List<String>, base as String), IsonDrone.frequencyHz(labels, frequencies as List<Double>, base))
            },
        )
    }

    // ── YIN ──────────────────────────────────────────────────────────────────

    /** A signal both sides build alike: integer arithmetic, divided by powers of two, so every sample is exact. */
    private fun signal(kind: String, size: Int, a: Int, b: Int): FloatArray {
        var seed = a
        return FloatArray(size) { i ->
            when (kind) {
                "saw" -> ((i * b) % a - a / 2) / 64f
                "triangle" -> (kotlin.math.abs((i * b) % a - a / 2) - a / 4) / 32f
                "square" -> if ((i * b) % a < a / 2) 0.5f else -0.5f
                "noise" -> {
                    seed = seed * 1103515245 + 12345
                    ((seed ushr 16) and 0x7fff) / 32768f - 0.5f
                }
                "noisySaw" -> {
                    seed = seed * 1103515245 + 12345
                    ((i * b) % a - a / 2) / 64f + (((seed ushr 16) and 0x7fff) / 32768f - 0.5f) / 8f
                }
                else -> 0f
            }
        }
    }

    fun yin(): Map<String, Any?> {
        val cases = listOf(
            listOf("saw", 2048, 100, 1, 44100), listOf("saw", 2048, 201, 2, 44100), listOf("saw", 2048, 401, 4, 48000),
            listOf("saw", 1024, 55, 1, 44100), listOf("saw", 2048, 630, 1, 44100), listOf("saw", 2048, 37, 1, 44100),
            listOf("triangle", 2048, 168, 1, 44100), listOf("triangle", 2048, 333, 2, 44100), listOf("triangle", 4096, 1300, 3, 48000),
            listOf("square", 2048, 147, 1, 44100), listOf("square", 1024, 64, 1, 16000),
            listOf("noise", 2048, 7, 0, 44100), listOf("noise", 2048, 12345, 0, 48000),
            listOf("noisySaw", 2048, 98, 1, 44100), listOf("noisySaw", 2048, 9, 0, 44100),
            listOf("silence", 2048, 1, 1, 44100), listOf("saw", 7, 4, 1, 44100), listOf("saw", 8, 4, 1, 44100),
            listOf("saw", 2048, 100, 1, 0), listOf("saw", 2048, 100, 1, 100), listOf("saw", 64, 8, 1, 44100),
            listOf("saw", 2048, 100, 1, 1200), listOf("saw", 2048, 100, 1, 1),
        )
        return linkedMapOf(
            "constants" to listOf(YinPitchDetector.DEFAULT_THRESHOLD, YinPitchDetector.MIN_FREQUENCY_HZ, YinPitchDetector.MAX_FREQUENCY_HZ),
            "cases" to cases.map { (kind, size, a, b, rate) ->
                val samples = signal(kind as String, size as Int, a as Int, b as Int)
                listOf(
                    kind, size, a, b, rate,
                    listOf(samples[0].toDouble(), samples[samples.size / 2].toDouble(), samples.last().toDouble()),
                    YinPitchDetector.detect(samples, rate as Int).toDouble(),
                    YinPitchDetector.detect(samples, rate, 0.05).toDouble(),
                    YinPitchDetector.detect(samples, rate, 0.6).toDouble(),
                )
            },
        )
    }

    // ── the ear trainer ──────────────────────────────────────────────────────

    /** A [Random] whose `nextInt(until)` returns the index it is given, so a fixture can pick every choice. */
    private class Scripted(private val index: Int) : kotlin.random.Random() {
        override fun nextBits(bitCount: Int): Int = error("only nextInt(until) is scripted")
        override fun nextInt(until: Int): Int = index.also { require(it in 0 until until) }
    }

    fun earTrainer(): Map<String, Any?> {
        val questions = EarTrainerLevel.entries.flatMap { level ->
            (listOf<Mode?>(null) + Mode.entries).flatMap { previous ->
                val size = level.modes.count { it != previous }.takeIf { it > 0 } ?: level.modes.size
                (0 until size).map { index -> listOf(level.key, previous?.key, index, EarTrainerQuestions.next(level, previous, Scripted(index)).key) }
            }
        }
        val random = Random(54)
        var scores = EarTrainerScores()
        val records = List(40) {
            val mode = Mode.entries[random.nextInt(8)]
            val correct = random.nextBoolean()
            scores = scores.record(mode, correct)
            listOf(mode.key, correct, Mode.entries.map { m -> scores.of(m).let { listOf(it.answered, it.correct) } }, EarTrainerScoresCodec.encode(scores))
        }
        val texts: List<String?> = listOf(
            null, "", "  ", "x", "[]", "{}", """{"modes":{}}""", """{"modes":[]}""",
            """{"schemaVersion":1,"modes":[{"mode":"first","answered":5,"correct":3},{"mode":"varys","answered":2,"correct":2}]}""",
            """{"schemaVersion":9,"modes":[{"mode":"first","answered":5,"correct":3},{"mode":"first","answered":4,"correct":1}]}""",
            """{"modes":[1,null,"x",{"mode":"none","answered":1,"correct":1},{"answered":1,"correct":1},{"mode":"second","answered":-1,"correct":0},{"mode":"second","answered":1,"correct":2},{"mode":"second","answered":3,"correct":-1},{"mode":"third","correct":0},{"mode":"third","answered":2}]}""",
            """{"modes":[{"mode":"fourth","answered":"4","correct":"2.9"},{"mode":"plagal_first","answered":3.7,"correct":true}]}""",
            """{"modes":[{"mode":"first","answered":2147483647,"correct":0},{"mode":"first","answered":1,"correct":1}]}""",
        )
        return linkedMapOf(
            "levels" to EarTrainerLevel.entries.map { listOf(it.name, it.key, it.modes.map { m -> m.key }, it.withIson) },
            "default" to EarTrainerLevel.DEFAULT.key,
            "fromKey" to listOf(null, "", "kyrioi", "all", "all_without_ison", "KYRIOI", "x").map { listOf(it, EarTrainerLevel.fromKey(it)?.key) },
            "questions" to questions,
            "phrase" to listOf(EarTrainerPhrase.STEPS_ABOVE, EarTrainerPhrase.STEPS_BELOW, EarTrainerPhrase.NOTE_MILLIS, EarTrainerPhrase.LAST_NOTE_MILLIS),
            "phrases" to Mode.entries.map { mode ->
                listOf(mode.key, EarTrainerPhrase.rungs(mode).map(::step), step(EarTrainerPhrase.ison(mode)), EarTrainerPhrase.moriaFromBase(mode))
            },
            "records" to records,
            "decode" to texts.map { text -> listOf(text, EarTrainerScoresCodec.decode(text).let { s -> Mode.entries.map { m -> s.byMode[m]?.let { listOf(it.answered, it.correct) } } }) },
        )
    }
}
