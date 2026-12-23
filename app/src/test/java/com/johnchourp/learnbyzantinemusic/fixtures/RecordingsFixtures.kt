package com.johnchourp.learnbyzantinemusic.fixtures

import com.johnchourp.learnbyzantinemusic.modes.EightModeScaleDefinitions
import com.johnchourp.learnbyzantinemusic.music.Mode
import com.johnchourp.learnbyzantinemusic.music.PhthongName
import com.johnchourp.learnbyzantinemusic.recordings.RecordingDocumentOps
import com.johnchourp.learnbyzantinemusic.recordings.RecordingFormatOption
import com.johnchourp.learnbyzantinemusic.recordings.analysis.AlignmentStep
import com.johnchourp.learnbyzantinemusic.recordings.analysis.AnalysisSettingsStore
import com.johnchourp.learnbyzantinemusic.recordings.analysis.MelodyComparison
import com.johnchourp.learnbyzantinemusic.recordings.analysis.ModeScalePositions
import com.johnchourp.learnbyzantinemusic.recordings.analysis.PhthongSegmenter
import com.johnchourp.learnbyzantinemusic.recordings.analysis.PitchFrame
import com.johnchourp.learnbyzantinemusic.recordings.analysis.PitchTrack
import com.johnchourp.learnbyzantinemusic.recordings.analysis.PitchTrackAnalyzer
import com.johnchourp.learnbyzantinemusic.recordings.analysis.SequenceAligner
import com.johnchourp.learnbyzantinemusic.recordings.analysis.StoredPhthongs
import com.johnchourp.learnbyzantinemusic.recordings.analysis.SungNote
import com.johnchourp.learnbyzantinemusic.recordings.player.LoopRegion
import com.johnchourp.learnbyzantinemusic.recordings.player.PlaybackTuning
import com.johnchourp.learnbyzantinemusic.recordings.session.RecordingFiles
import com.johnchourp.learnbyzantinemusic.recordings.session.RecordingMeta
import com.johnchourp.learnbyzantinemusic.recordings.session.RecordingTarget
import java.io.File
import java.nio.file.Files
import java.time.Instant
import java.time.LocalDateTime
import java.time.ZoneId
import java.time.ZoneOffset
import kotlin.math.pow

/**
 * The recordings' pure logic for the Ionic port (ClickUp `1amndjntq9a`, PR 1): formats, file names, the
 * sidecar, the player's loop and tuning, and the analysis from pitch track to compared melody.
 *
 * Times are written as their wall-clock time taken in UTC, so a fixture is the same on every machine; the
 * TypeScript side compares them in UTC too, while the app itself reads them in the phone's zone, as the
 * native app does. The native code reads this machine's zone, and [asUtc] and [fromUtc] convert, without
 * changing the zone of the JVM.
 */
internal object RecordingsFixtures {

    // ── formats ──────────────────────────────────────────────────────────────

    /** Below API 29 the native app records neither MP3 nor opus: decision 3 of subtask 00, on every phone. */
    private const val SDK_WITHOUT_OPUS = 28

    fun formats(): Map<String, Any?> {
        val stored = listOf(
            null, "", " ", "\t", "flac", "FLAC", "Flac", "mp3", "MP3", "wav", "WAV", "aac", "m4a", "M4A",
            "opus", "OPUS", "ogg", "xyz", " flac", "flac ", "mp4",
        )
        val files = listOf(
            "a.flac", "A.FLAC", "x.mp3", "x.opus", "x.ogg", "noext", "", ".wav", "a.b.m4a", "a. wav ", "a.wav.",
            "a.Aac", "x.MP4", "recording_20240115_093000.wav",
        )
        return linkedMapOf(
            "entries" to RecordingFormatOption.entries.map {
                listOf(it.name, it.extension, it.mimeType, it.isRecordableOn(SDK_WITHOUT_OPUS))
            },
            "recordable" to RecordingFormatOption.recordableOn(SDK_WITHOUT_OPUS).map { it.name },
            "forRecording" to stored.map { listOf(it, RecordingFormatOption.forRecording(it, SDK_WITHOUT_OPUS).name) },
            "files" to files.map {
                listOf(it, RecordingFormatOption.supportsFileName(it), RecordingFormatOption.resolveMimeTypeByFileName(it))
            },
        )
    }

    // ── names, folders and the sidecar ───────────────────────────────────────

    fun files(): Map<String, Any?> {
        val names = listOf(
            "recording_20240115_093000.flac", "recording_20240229_235959.wav", "recording_20230229_120000.m4a",
            "recording_20240431_000000.aac", "recording_20241301_000000.wav", "recording_20240100_000000.wav",
            "recording_20240132_000000.wav", "recording_20241231_240000.wav", "recording_20241231_240100.wav",
            "recording_20240101_236000.wav", "recording_20240101_235960.wav", "recording_00000101_000000.wav",
            "recording_00010101_000000.wav", "recording_20240115_093000", "recording_20240115_093000.tar.gz",
            "Recording_20240115_093000.wav", "recording_20240115_093000.FLAC", "recording_2024011_093000.wav",
            "recording_99991231_235959.wav", "x recording_20240115_093000.wav",
        )
        val parse = listOf("a.wav", "a.b.wav", ".wav", "a.", "noext", "", ".", "..", "a..b", " a .wav")
        val sanitize = listOf("  name  ", "a/b", "/", "a//b ", "\tχ/ψ\n", "")
        val millis = listOf(0L, 1_705_311_000_000L, -1L, 253_402_300_799_000L, 951_782_400_000L)
        val prefixes = listOf(
            listOf("01 Κύριε", "01 "), listOf("01", "01 "), listOf("01 ", "01 "), listOf("011", "01 "),
            listOf("1 Κύριε", "01 "), listOf(null, "01 "), listOf("anything", " "), listOf("anything", ""),
            listOf("Ήχος Α΄", "Ήχος Α΄"), listOf("Ήχος", "Ήχος Α΄"), listOf("01", "01"), listOf("01x", "01"),
        )
        val folders = listOf("Δοξαστικό", "01 Κύριε ἐκέκραξα", "02 Στιχηρά", "01", "Νέος")
        val picks = listOf(
            listOf("Δοξαστικό", null), listOf("Δοξαστικό", "01 "), listOf("01 Ἄλλο", "01 "), listOf("02 Άλλο", "02 "),
            listOf("03 Άλλο", "03 "), listOf("Νέος", "05 "), listOf("χ", null), listOf("01", "01 "),
        )
        val metas = listOf(
            RecordingMeta(),
            RecordingMeta(baseName = "recording_20240115_093000"),
            RecordingMeta(RecordingTarget(listOf("Ήχος Α΄", "01 Κύριε"), "01 ", "Κύριε ἐκέκραξα"), "recording_20240115_093000"),
            RecordingMeta(RecordingTarget(listOf("a/b", "\"q\"", "\\"), null, "label \n")),
        )
        val sidecars = listOf(
            """{"version":1,"baseName":"recording_1","folder":["A","",{"x":1},2,"B"],"matchPrefix":"01 ","label":"L"}""",
            """{"version":1,"folder":"notalist","matchPrefix":"  ","label":""}""",
            """{"baseName":"recording_2"}""",
            """{}""",
            """[]""",
            """not json""",
            """{"folder":["Ήχος Α΄"],"label":"\/ok"}""",
        )
        val dir = Files.createTempDirectory("lbm-sidecar").toFile()
        try {
            return linkedMapOf(
                "timestamps" to names.map { listOf(it, RecordingDocumentOps.resolveCreationLikeTimestamp(it)?.let(::asUtc)) },
                "parse" to parse.map { RecordingDocumentOps.parseFileName(it).let { p -> listOf(it, p.baseName, p.extension) } },
                "sanitize" to sanitize.map { listOf(it, RecordingDocumentOps.sanitizeName(it)) },
                "baseNames" to millis.map { listOf(it, RecordingFiles.baseNameFor(fromUtc(it))) },
                "sidecarNames" to listOf("recording_1.wav", "a.b.wav", "noext", ".wav").map {
                    listOf(it, RecordingFiles.sidecarOf(File(dir, it)).name)
                },
                "matchesPrefix" to prefixes.map { (folder, prefix) -> listOf(folder, prefix, RecordingTarget.matchesPrefix(folder, prefix!!)) },
                "pickFolder" to linkedMapOf(
                    "folders" to folders,
                    "cases" to picks.map { (segment, prefix) ->
                        listOf(segment, prefix, RecordingTarget.pickFolder(folders, segment!!, prefix) { it })
                    },
                ),
                "written" to metas.map { meta ->
                    val wav = File(dir, "w.wav")
                    check(RecordingFiles.writeMeta(wav, meta))
                    listOf(meta(meta), RecordingFiles.sidecarOf(wav).readText(Charsets.UTF_8))
                },
                "read" to sidecars.map { text ->
                    val wav = File(dir, "r.wav")
                    RecordingFiles.sidecarOf(wav).writeText(text, Charsets.UTF_8)
                    listOf(text, RecordingFiles.readMeta(wav)?.let(::meta))
                },
                "namedAt" to listOf(
                    listOf(meta(RecordingMeta().namedAt(fromUtc(1_705_311_000_000L)))),
                    listOf(meta(RecordingMeta(baseName = "kept").namedAt(fromUtc(1_705_311_000_000L)))),
                ),
            )
        } finally {
            dir.deleteRecursively()
        }
    }

    private fun meta(meta: RecordingMeta): Map<String, Any?> = linkedMapOf(
        "folderSegments" to meta.target.folderSegments,
        "folderMatchPrefix" to meta.target.folderMatchPrefix,
        "label" to meta.target.label,
        "baseName" to meta.baseName,
    )

    /** An instant read in this machine's zone, as the instant of the same wall-clock time in UTC. */
    private fun asUtc(millis: Long): Long =
        LocalDateTime.ofInstant(Instant.ofEpochMilli(millis), ZoneId.systemDefault()).toInstant(ZoneOffset.UTC).toEpochMilli()

    /** The instant whose wall-clock time in this machine's zone is that of [utcMillis] in UTC. */
    private fun fromUtc(utcMillis: Long): Long =
        LocalDateTime.ofInstant(Instant.ofEpochMilli(utcMillis), ZoneOffset.UTC).atZone(ZoneId.systemDefault()).toInstant().toEpochMilli()

    // ── the player ───────────────────────────────────────────────────────────

    fun player(): Map<String, Any?> {
        val marks = listOf(-100, 0, 1, 250, 499, 500, 501, 1000, 4999, 5000, 6000)
        val durations = listOf(-5, 0, 400, 1000, 5000)
        val speeds = listOf(-1.0f, 0f, 0.25f, 0.5f, 0.6f, 0.75f, 0.999f, 1f, 1.5f, Float.MAX_VALUE)
        return linkedMapOf(
            "minLengthMs" to LoopRegion.MIN_LENGTH_MS,
            "loops" to durations.flatMap { duration ->
                marks.flatMap { a ->
                    marks.map { b -> listOf(a, b, duration, LoopRegion.of(a, b, duration)?.let { listOf(it.startMs, it.endMs) }) }
                }
            },
            "wrap" to listOf(0, 999, 1000, 1999, 2000, 2001, 9000).map { listOf(it, LoopRegion(1000, 2000).wrap(it)) },
            "speedBounds" to listOf(PlaybackTuning.MIN_SPEED, PlaybackTuning.MAX_SPEED),
            "speeds" to speeds.map { listOf(it, PlaybackTuning().withSpeed(it).speed) },
            "shifts" to (-40..40).map { moria ->
                val tuning = PlaybackTuning().withShift(moria)
                listOf(moria, tuning.shiftMoria, tuning.pitchRatio, tuning.isDefault)
            },
        )
    }

    // ── the analysis ─────────────────────────────────────────────────────────

    fun analysis(): Map<String, Any?> {
        val definitions = linkedMapOf(
            "DIATONIC" to EightModeScaleDefinitions.DIATONIC,
            "SOFT_CHROMATIC" to EightModeScaleDefinitions.SOFT_CHROMATIC,
            "HARD_CHROMATIC" to EightModeScaleDefinitions.HARD_CHROMATIC,
            "ENHARMONIC" to EightModeScaleDefinitions.ENHARMONIC,
            "ENHARMONIC_VARYS" to EightModeScaleDefinitions.ENHARMONIC_VARYS,
        )
        return linkedMapOf(
            "constants" to linkedMapOf(
                "window" to PitchTrackAnalyzer.WINDOW,
                "hop" to PitchTrackAnalyzer.HOP,
                "minNoteFrames" to PhthongSegmenter.MIN_NOTE_FRAMES,
                "maxGapFrames" to PhthongSegmenter.MAX_GAP_FRAMES,
            ),
            "positions" to linkedMapOf(
                "modes" to Mode.entries.map {
                    listOf(it.key, ModeScalePositions.forMode(it).toList(), ModeScalePositions.defaultStartPhthong(it).name)
                },
                "definitions" to definitions.map { (name, definition) -> listOf(name, ModeScalePositions.forDefinition(definition).toList()) },
            ),
            "resolveMode" to listOf(
                listOf(null, null), listOf("third", null), listOf(null, "varys"), listOf("third", "varys"),
                listOf("bogus", "varys"), listOf("bogus", "bogus"), listOf("", null), listOf("THIRD", null),
            ).map { (stored, requested) -> listOf(stored, requested, AnalysisSettingsStore.resolveMode(stored, requested).key) },
            "contextKeys" to listOf(
                AnalysisSettingsStore.hymnKey("first", "01"),
                AnalysisSettingsStore.recordingKey("content://x/tree/a%2Fb/document/a%2Fb%2Fc.wav"),
            ),
            "nearestDegree" to definitions.map { (name, definition) ->
                val positions = ModeScalePositions.forDefinition(definition)
                listOf(name, (-160..320).map { half -> PhthongSegmenter.nearestDegree(half / 2.0, positions).toList() })
            },
            "phthongAt" to (-15..15).map { degree -> PhthongSegmenter.phthongAt(degree).let { listOf(degree, it.name.name, it.octave) } },
            "scaleSteps" to PhthongName.entries.flatMap { from -> PhthongName.entries.map { to -> MelodyComparison.scaleSteps(from, to) } },
            "alignments" to alignments(),
            "stored" to listOf(
                null, "", ",", "NI,PA,VOU", "KE", "ZO,NI", "NI,XX,PA", "XX", "ni", " KE", "KE ", "NI,,PA", "Νη",
                "VOU,VOU,VOU", "NI,PA,VOU,GA,DI,KE,ZO",
            ).map { listOf(it, StoredPhthongs.decodeList(it).map { p -> p.name }, StoredPhthongs.decode(it)?.name) },
            "tracks" to signalTracks(),
            "segments" to syntheticSegments(),
        )
    }

    private fun alignments(): List<Any?> {
        var seed = 20241204
        fun next(bound: Int): Int {
            seed = seed * 1103515245 + 12345
            return ((seed ushr 16) and 0x7fff) % bound
        }
        val names = PhthongName.entries
        return (0 until 80).map {
            val expected = List(next(7)) { names[next(4)] }
            val sung = List(next(7)) { names[next(4)] }
            val result = SequenceAligner.align(expected, sung)
            val comparison = MelodyComparison.of(expected, sung.map { phthong -> note(phthong) })
            listOf(
                expected.map { e -> e.name },
                sung.map { s -> s.name },
                result.steps.map(::step),
                result.matches,
                result.extras,
                result.accuracy,
                comparison?.let { c -> c.alignment.steps.filterIsInstance<AlignmentStep.Substitution>().map(c::stepsOff) },
            )
        }
    }

    private fun note(phthong: PhthongName) = SungNote(phthong, 0, 0L, 0L, 0.0, 0.0)

    private fun step(step: AlignmentStep): List<Any?> = when (step) {
        is AlignmentStep.Match -> listOf("Match", step.expected, step.sung)
        is AlignmentStep.Substitution -> listOf("Substitution", step.expected, step.sung)
        is AlignmentStep.Missing -> listOf("Missing", step.expected, null)
        is AlignmentStep.Extra -> listOf("Extra", null, step.sung)
    }

    /**
     * Saw waves of whole-sample periods and silences, alike on both sides: every sample is an integer
     * divided by 64, so it is exact in 32 bits and only the analysis can differ.
     */
    private fun signal(parts: List<List<Int>>): FloatArray {
        val out = ArrayList<Float>()
        for ((period, length) in parts) {
            for (i in 0 until length) out += if (period == 0) 0f else ((i % period) - period / 2) / 64f
        }
        return out.toFloatArray()
    }

    private fun signalTracks(): List<Any?> {
        val melodies = listOf(
            listOf(listOf(100, 8820), listOf(0, 3000), listOf(89, 8820), listOf(80, 6000), listOf(0, 2000), listOf(100, 5000)),
            listOf(listOf(150, 4000), listOf(134, 4000), listOf(120, 4000), listOf(0, 700), listOf(120, 4000), listOf(150, 9000)),
            listOf(listOf(0, 5000), listOf(67, 3000), listOf(75, 3000), listOf(0, 1023)),
            listOf(listOf(100, 1023)),
            listOf(listOf(100, 1024)),
            listOf(listOf(0, 4000)),
        )
        return melodies.map { parts ->
            val track = PitchTrackAnalyzer.analyze(signal(parts), 22_050)
            linkedMapOf(
                "parts" to parts,
                "track" to track(track),
                "analyses" to Mode.entries.map { mode ->
                    val positions = ModeScalePositions.forMode(mode)
                    val start = ModeScalePositions.defaultStartPhthong(mode)
                    val niHz = PhthongSegmenter.calibrate(track, positions, start)
                    listOf(mode.key, niHz, niHz?.let { PhthongSegmenter.segment(track, it, positions).map(::sung) })
                },
            )
        }
    }

    /** Frame-level tracks as `PhthongSegmenterTest` builds them, for every mode, its start and a few offsets. */
    private fun syntheticSegments(): List<Any?> {
        val singerNi = 196.0
        val hopMs = 23.2
        val melodies = listOf(
            listOf(listOf(1, 0, 12, 0.0), listOf(2, 0, 12, 0.0), listOf(3, 0, 12, 0.0), listOf(-1, 0, 4, 0.0), listOf(2, 0, 12, 0.0), listOf(1, 0, 12, 0.0), listOf(0, 0, 12, 0.0)),
            listOf(listOf(1, 0, 12, 0.0), listOf(-1, 0, 5, 0.0), listOf(1, 0, 12, 0.0), listOf(-1, 0, 1, 0.0), listOf(1, 0, 12, 0.0)),
            listOf(listOf(4, 0, 10, 0.0), listOf(5, 0, 2, 0.0), listOf(4, 0, 10, 0.0), listOf(4, 0, 3, 0.0)),
            listOf(listOf(6, -1, 12, 0.0), listOf(0, 0, 12, -2.5), listOf(1, 1, 12, 3.0), listOf(6, 0, 8, 5.5), listOf(0, 1, 8, -4.0)),
            listOf(listOf(-1, 0, 3, 0.0), listOf(2, 0, 3, 0.0), listOf(3, 0, 3, 7.0), listOf(5, 0, 6, 0.0)),
            listOf(listOf(-1, 0, 6, 0.0)),
        )
        return Mode.entries.flatMap { mode ->
            val positions = ModeScalePositions.forMode(mode)
            melodies.map { parts ->
                val frames = ArrayList<PitchFrame>()
                for (part in parts) {
                    val phthong = part[0] as Int
                    val octave = part[1] as Int
                    val offset = part[3] as Double
                    repeat(part[2] as Int) {
                        val hz = if (phthong < 0) {
                            PitchFrame.UNVOICED
                        } else {
                            val moria = octave * 72.0 + positions[phthong] + offset
                            (singerNi * 2.0.pow(moria / 72.0)).toFloat()
                        }
                        frames += PitchFrame((frames.size * hopMs).toLong(), hz)
                    }
                }
                val track = PitchTrack(frames, hopMs, (frames.size * hopMs).toLong())
                val start = ModeScalePositions.defaultStartPhthong(mode)
                val niHz = PhthongSegmenter.calibrate(track, positions, start)
                linkedMapOf(
                    "mode" to mode.key,
                    "track" to track(track),
                    "niHz" to niHz,
                    "atSingerNi" to PhthongSegmenter.segment(track, singerNi, positions).map(::sung),
                    "calibrated" to niHz?.let { PhthongSegmenter.segment(track, it, positions).map(::sung) },
                )
            }
        }
    }

    private fun track(track: PitchTrack): Map<String, Any?> = linkedMapOf(
        "frames" to track.frames.map { listOf(it.timeMs, it.frequencyHz) },
        "hopMs" to track.hopMs,
        "durationMs" to track.durationMs,
    )

    private fun sung(note: SungNote): List<Any?> =
        listOf(note.phthong.name, note.octave, note.startMs, note.endMs, note.deviationMoria, note.moria, note.isInTune)
}
