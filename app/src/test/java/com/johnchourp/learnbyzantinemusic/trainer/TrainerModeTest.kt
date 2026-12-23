package com.johnchourp.learnbyzantinemusic.trainer

import com.johnchourp.learnbyzantinemusic.music.ByzantineTuning
import com.johnchourp.learnbyzantinemusic.music.IntonationProfile
import com.johnchourp.learnbyzantinemusic.music.Mode
import com.johnchourp.learnbyzantinemusic.music.PhthongName
import com.johnchourp.learnbyzantinemusic.music.PhthongName.KE
import com.johnchourp.learnbyzantinemusic.music.PhthongName.PA
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * A correct φθόγγος of the soft chromatic greens in its own ήχος and not in the diatonic one
 * (ClickUp `869f5x24v`, F2).
 *
 * The Β΄ ήχος is soft chromatic: its Πα sits at 8 μόρια above Νη and its Κε at 50, the diatonic ones at
 * 12 and 54; the other five φθόγγοι coincide (ClickUp `1amndjnwyam`). Four μόρια used to be exactly on the
 * old ±4 tolerance; since H1 it is outside ±3, so the Trainer can now tell them apart — which is the point.
 */
class TrainerModeTest {

    private val second = TrainerScale(Mode.SECOND)

    /** A voice that sings [phthong] exactly where the Β΄ ήχος puts it. */
    private fun softChromaticHz(phthong: PhthongName): Double = second.frequencyHz(TrainerNote(phthong))

    /** The voice check's verdict on one note of [target], sung at [hz], on [scale]. */
    private fun greens(scale: TrainerScale, target: PhthongName, hz: Double): Boolean {
        val evaluator = PitchGreeningEvaluator(listOf(target))
        var verdict: GreeningResult? = null
        repeat(PitchGreeningEvaluator.DEFAULT_MIN_STABLE_FRAMES) {
            evaluator.onFrame(scale.match(hz))?.let { verdict = it }
        }
        return verdict!!.matched
    }

    @Test
    fun theSecondModeLowersOnlyPaAndKe() {
        val lowered = mapOf(PA to 8.0, KE to 50.0)
        PhthongName.entries.forEach { phthong ->
            val diatonic = ByzantineTuning.moriaFromNi(TrainerScale.DIATONIC.frequencyHz(TrainerNote(phthong)))
            val expected = lowered[phthong] ?: diatonic
            assertEquals("$phthong", expected, ByzantineTuning.moriaFromNi(softChromaticHz(phthong)), 1e-9)
            // 4 μόρια lower — beyond the one tolerance of IntonationProfile.
            if (phthong in lowered) assertEquals("$phthong", 4.0, diatonic - expected, 1e-9)
        }
        assertTrue(4.0 > IntonationProfile.IN_TUNE_MORIA)
    }

    @Test
    fun softChromaticPaAndKeGreenInTheSecondModeAndNotOnTheDiatonic() {
        listOf(PA, KE).forEach { phthong ->
            assertTrue("Β΄ $phthong", greens(second, phthong, softChromaticHz(phthong)))
            assertFalse("«Διατονικός» $phthong", greens(TrainerScale.DIATONIC, phthong, softChromaticHz(phthong)))
            assertFalse("Α΄ $phthong, diatonic too", greens(TrainerScale(Mode.FIRST), phthong, softChromaticHz(phthong)))
            // On the diatonic it is still heard as itself — just 4 μόρια flat, which is out.
            val heard = TrainerScale.DIATONIC.match(softChromaticHz(phthong))!!
            assertEquals(phthong, heard.phthong)
            assertEquals(-4.0, heard.deviationMoria, 1e-9)
        }
    }

    @Test
    fun everyModeGreensItsOwnNotes() {
        Mode.entries.forEach { mode ->
            val scale = TrainerScale(mode)
            PhthongName.entries.forEach { phthong ->
                assertTrue("$mode $phthong", greens(scale, phthong, scale.frequencyHz(TrainerNote(phthong))))
            }
        }
    }
}
