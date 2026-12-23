package com.johnchourp.learnbyzantinemusic.recordings.analysis

import com.johnchourp.learnbyzantinemusic.modes.EightModeScaleDefinitions
import com.johnchourp.learnbyzantinemusic.modes.IsonDrone
import com.johnchourp.learnbyzantinemusic.music.ByzantineTuning
import com.johnchourp.learnbyzantinemusic.modes.ModeScaleBase
import com.johnchourp.learnbyzantinemusic.modes.ModeScaleDefinition
import com.johnchourp.learnbyzantinemusic.music.Mode
import com.johnchourp.learnbyzantinemusic.music.PhthongName

/**
 * Where the seven phthongs sit in a mode's scale, in moria above Νη (0 ≤ position < 72), taken
 * from the same interval tables the 8 Ήχοι screen uses ([EightModeScaleDefinitions]). Indexed by
 * [PhthongName.ordinal] (Νη, Πα, Βου, Γα, Δι, Κε, Ζω) — which is why that order is frozen. For the
 * diatonic genus this is exactly the Melody Trainer's table (`diatonicMoriaFromNi` in
 * `TrainerPitchTable.kt`).
 *
 * Both functions take a [Mode], not a key (ClickUp `869f5x299`): an unknown key used to fall through
 * here silently to the diatonic scale from Νη. Keys are now parsed where they enter the app, and a
 * stored one that names no mode falls back there, explicitly — see `AnalysisSettingsStore.resolveMode`.
 */
object ModeScalePositions {
    /** The octave size is declared once, in ByzantineTuning — never re-stated here. */
    const val MORIA_PER_OCTAVE = ByzantineTuning.MORIA_PER_OCTAVE

    fun forMode(mode: Mode): IntArray = forDefinition(mode.scale)

    fun forDefinition(definition: ModeScaleDefinition): IntArray {
        val intervals = definition.intervals
        require(intervals.size == 7 && intervals.sum() == MORIA_PER_OCTAVE) { "A scale needs 7 intervals summing to 72 moria" }
        return when (definition.base) {
            // Νη-based tables start at Νη: Νη 0, Πα = i0, Βου = i0 + i1, …
            ModeScaleBase.NI -> IntArray(7) { index -> intervals.take(index).sum() }
            // Πα-based tables start at Πα; Νη sits one interval (the last) below it.
            ModeScaleBase.PA -> {
                val niBelowPa = intervals.last()
                IntArray(7) { index -> if (index == 0) 0 else niBelowPa + intervals.take(index - 1).sum() }
            }
        }
    }

    /**
     * The phthong the melody is assumed to start on unless the user picks another: the base of the
     * mode's ison ([IsonDrone.base]), since that is what a singer who practises over the ison starts from.
     *
     * Until 2026-12-23 it was the one martyria that `Mode` had for each ήχος then, another φθόγγος in Β΄ (Πα,
     * ison on Δι), Δ΄ (Βου, on Δι), πλ. Β΄ (Δι, on Πα) and Βαρύς (Ζω, on Γα): a singer who starts on today's ison and leaves that
     * default would get every φθόγγος named wrong. Owner's decision, ClickUp `1amndjnwybn`. A start already
     * stored is not touched.
     */
    fun defaultStartPhthong(mode: Mode): PhthongName = IsonDrone.base(mode).name
}
