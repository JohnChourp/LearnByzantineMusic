package com.johnchourp.learnbyzantinemusic.recordings.analysis

import com.johnchourp.learnbyzantinemusic.modes.EightModeScaleDefinitions
import com.johnchourp.learnbyzantinemusic.music.Mode
import com.johnchourp.learnbyzantinemusic.music.PhthongName
import com.johnchourp.learnbyzantinemusic.trainer.diatonicMoriaFromNi
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class ModeScalePositionsTest {

    @Test
    fun diatonicMatchesTheTrainerTable() {
        val expected = PhthongName.entries.map { it.diatonicMoriaFromNi }.toIntArray()
        assertArrayEquals(expected, ModeScalePositions.forMode(Mode.FIRST))
        assertArrayEquals(expected, ModeScalePositions.forMode(Mode.PLAGAL_FOURTH))
    }

    @Test
    fun chromaticAndEnharmonicPositions() {
        assertArrayEquals(intArrayOf(0, 8, 22, 30, 42, 50, 64), ModeScalePositions.forDefinition(EightModeScaleDefinitions.SOFT_CHROMATIC))
        assertArrayEquals(intArrayOf(0, 4, 10, 30, 34, 46, 52), ModeScalePositions.forDefinition(EightModeScaleDefinitions.HARD_CHROMATIC))
        assertArrayEquals(intArrayOf(0, 12, 24, 30, 42, 54, 60), ModeScalePositions.forDefinition(EightModeScaleDefinitions.ENHARMONIC))
        assertArrayEquals(intArrayOf(0, 12, 18, 30, 42, 54, 60), ModeScalePositions.forDefinition(EightModeScaleDefinitions.ENHARMONIC_VARYS))
    }

    @Test
    fun everyModeHasSevenAscendingPositionsWithinAnOctave() {
        for (mode in Mode.entries) {
            val modeKey = mode.key
            val positions = ModeScalePositions.forMode(mode)
            assertEquals(modeKey, 7, positions.size)
            assertEquals(modeKey, 0, positions[0])
            for (index in 1 until positions.size) {
                assertTrue(modeKey, positions[index] > positions[index - 1])
            }
            assertTrue(modeKey, positions.last() < ModeScalePositions.MORIA_PER_OCTAVE)
        }
    }

    @Test
    fun defaultStartPhthongsFollowTheModeSigns() {
        assertEquals(PhthongName.PA, ModeScalePositions.defaultStartPhthong(Mode.FIRST))
        assertEquals(PhthongName.GA, ModeScalePositions.defaultStartPhthong(Mode.THIRD))
        assertEquals(PhthongName.VOU, ModeScalePositions.defaultStartPhthong(Mode.FOURTH))
        assertEquals(PhthongName.KE, ModeScalePositions.defaultStartPhthong(Mode.PLAGAL_FIRST))
        assertEquals(PhthongName.DI, ModeScalePositions.defaultStartPhthong(Mode.PLAGAL_SECOND))
        assertEquals(PhthongName.ZO, ModeScalePositions.defaultStartPhthong(Mode.VARYS))
        assertEquals(PhthongName.NI, ModeScalePositions.defaultStartPhthong(Mode.PLAGAL_FOURTH))
    }
}
