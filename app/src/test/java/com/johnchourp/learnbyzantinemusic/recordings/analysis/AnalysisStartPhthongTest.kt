package com.johnchourp.learnbyzantinemusic.recordings.analysis

import com.johnchourp.learnbyzantinemusic.modes.IsonDrone
import com.johnchourp.learnbyzantinemusic.music.Mode
import com.johnchourp.learnbyzantinemusic.music.PhthongName
import org.junit.Assert.assertEquals
import org.junit.Test

/**
 * Where the phthong analysis assumes a melody starts, for all eight modes (ClickUp `869f5x299`; the
 * old test skipped Β΄): on the base of the ison, since 2026-12-23 (owner's decision, ClickUp
 * `1amndjnwybn`).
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
    fun theStartIsTheIsonsBaseAndAnOpeningOfTheModeInAllButOne() {
        Mode.entries.forEach { mode ->
            assertEquals(mode.key, IsonDrone.base(mode).name, ModeScalePositions.defaultStartPhthong(mode))
        }
        // Πλ. Α΄: its ison holds Κε, the base of its heirmologic melodies (§ 87, p. 56); the book prints Πα alone (§ 89).
        assertEquals(listOf(Mode.PLAGAL_FIRST), Mode.entries.filter { ModeScalePositions.defaultStartPhthong(it) !in it.openings })
    }
}
