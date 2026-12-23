package com.johnchourp.learnbyzantinemusic.recordings.analysis

import com.johnchourp.learnbyzantinemusic.modes.IsonDrone
import com.johnchourp.learnbyzantinemusic.modes.ModeResources
import com.johnchourp.learnbyzantinemusic.music.Mode
import com.johnchourp.learnbyzantinemusic.music.PhthongName
import com.johnchourp.learnbyzantinemusic.summary_theory.ui.TESTIMONY_ROW
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Where the phthong analysis assumes a melody starts, for all eight modes (ClickUp `869f5x299`; the
 * old test skipped Β΄): on the base of the ison, since 2026-12-23 (owner's decision, ClickUp
 * `1amndjnwybn`). The mode's martyria, where it started before, must still agree with the column of the
 * «Μαρτυρίες» page that shows the mode.
 */
class AnalysisStartPhthongTest {

    @Test
    fun theAnalysisStartsOnTheseBases() {
        val expected = mapOf(
            Mode.FIRST to PhthongName.PA,
            Mode.SECOND to PhthongName.DI,
            Mode.THIRD to PhthongName.GA,
            Mode.FOURTH to PhthongName.DI,
            Mode.PLAGAL_FIRST to PhthongName.KE,
            Mode.PLAGAL_SECOND to PhthongName.PA,
            Mode.VARYS to PhthongName.GA,
            Mode.PLAGAL_FOURTH to PhthongName.NI,
        )
        Mode.entries.forEach { mode ->
            assertEquals(mode.key, expected.getValue(mode), ModeScalePositions.defaultStartPhthong(mode))
        }
    }

    @Test
    fun theStartIsTheIsonsBaseAndLeavesTheMartyriaInFourModes() {
        Mode.entries.forEach { mode ->
            assertEquals(mode.key, IsonDrone.base(mode).name, ModeScalePositions.defaultStartPhthong(mode))
        }
        val moved = Mode.entries.filter { it.martyria != ModeScalePositions.defaultStartPhthong(it) }
        assertEquals(listOf(Mode.SECOND, Mode.FOURTH, Mode.PLAGAL_SECOND, Mode.VARYS), moved)
    }

    @Test
    fun theMartyriaIsTheColumnOfTheTestimoniesPageThatShowsTheMode() {
        Mode.entries.forEach { mode ->
            val column = TESTIMONY_ROW.indexOfFirst { martyria ->
                martyria.modes.any { it.descRes == ModeResources.martyriaDescriptionRes(mode) }
            }
            assertTrue("${mode.key} has a badge on the page", column >= 0)
            // The row is Νη Πα Βου Γα Δι Κε Ζω Νη΄, so column c shows the c-th φθόγγος of the octave.
            assertEquals(mode.key, mode.martyria, PhthongName.entries[column % PhthongName.entries.size])
        }
    }
}
