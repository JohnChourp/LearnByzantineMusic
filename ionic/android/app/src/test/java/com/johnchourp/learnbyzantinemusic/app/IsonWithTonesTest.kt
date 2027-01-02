package com.johnchourp.learnbyzantinemusic.app

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.pow
import kotlin.math.sqrt

/** The απήχημα over the background ison (ClickUp 1amndjnxxwj): the twin of `tone-mixer.spec.ts`, on the service's own samples. */
class IsonWithTonesTest {

    private val timbres = listOf("CLEAN", "SOFT", "CRYSTAL")

    private fun sound(timbre: String, hz: Double = PA) = IsonWithTones(IsonTone(hz, timbre, RATE), timbre, RATE)

    private fun IsonWithTones.play(samples: Int) = ShortArray(samples).also { render(it) }

    private fun rms(samples: ShortArray) = sqrt(samples.sumOf { (it / 32_767.0).pow(2) } / samples.size)

    private fun largestStep(samples: ShortArray) = samples.toList().zipWithNext { a, b -> abs(b - a) }.max()

    @Test
    fun aSyllableOnTheIsonsPhthongDoublesItWheneverItStarts() {
        for (timbre in timbres) {
            // Every start a little further along the ison's wave, of 179 samples: 20 of them go all around it.
            for (after in 0 until 20) {
                val alone = sound(timbre).also { it.play(4_096 + after * 9) }
                val both = sound(timbre).also { it.play(4_096 + after * 9) }
                both.start(PA)
                // Past the 12 ms attack.
                alone.play(1_024)
                both.play(1_024)
                assertEquals("$timbre after $after", 2.0, rms(both.play(8_192)) / rms(alone.play(8_192)), 0.001)
            }
        }
    }

    @Test
    fun itFollowsTheIsonWhereAGlideTookIt() {
        val sound = sound("CLEAN", VOU).also { it.play(1_000) }
        sound.retune(PA)
        sound.play(RATE / 10)
        val alone = rms(sound.play(8_192))
        sound.start(PA)
        sound.play(1_024)
        assertEquals(2.0, rms(sound.play(8_192)) / alone, 0.01)
    }

    @Test
    fun aSyllableOnAnotherPhthongBeginsItsOwnWave() {
        val sound = sound("SOFT").also { it.play(4_099) }
        val ison = IsonTone(PA, "SOFT", RATE)
        repeat(4_099) { ison.next() }
        val syllable = IsonTone(VOU, "SOFT", RATE)
        sound.start(VOU)
        sound.play(4_096).forEach { assertEquals((ison.next() + syllable.next()) * 32_767, it.toDouble(), 1.0) }
    }

    @Test
    fun twoSyllablesInARowOnThePhthongOfTheIsonStayAboveItWithoutAJump() {
        val sound = sound("CLEAN").also { it.play(4_099) }
        val alone = rms(sound.play(8_192))
        sound.start(PA)
        sound.play(8_192)
        sound.start(PA)
        val over = sound.play(8_192)
        val steepest = 3.1 * IsonTone.AMPLITUDE * 32_767 * 2 * PI * PA / RATE
        assertTrue("a jump of ${largestStep(over)}", largestStep(over) < steepest)
        // One turn of the wave at a time, so that a short hole shows too.
        val turn = Math.round(RATE / PA).toInt()
        for (at in 0..over.size - turn step turn) {
            assertTrue("a hole at $at", rms(over.copyOfRange(at, at + turn)) / alone > 1.9)
        }
    }

    @Test
    fun aReleasedSyllableFadesIn40MsAndLeavesTheIsonAsItWas() {
        for (timbre in timbres) {
            val alone = sound(timbre).also { it.play(20_000) }
            val sound = sound(timbre).also { it.play(4_096) }
            sound.start(VOU)
            val steepest = largestStep(sound.play(20_000 - 4_096))
            sound.release()
            // A second release does not begin the fade again.
            sound.release()
            val fade = RATE * IsonWithTones.RELEASE_MS / 1000 + 1
            assertTrue(timbre, largestStep(sound.play(fade)) <= steepest * 1.02)
            alone.play(fade)
            assertEquals(timbre, alone.play(4_096).toList(), sound.play(4_096).toList())
        }
    }

    @Test
    fun aSyllableThatNobodyEndsEndsByItself() {
        val alone = sound("CLEAN")
        val sound = sound("CLEAN")
        sound.start(VOU)
        // The longest syllable, «Αργά», still sounds whole.
        val slow = RATE * 11 / 10
        assertTrue(rms(sound.play(slow).takeLast(4_096).toShortArray()) > 1.3 * rms(alone.play(slow).takeLast(4_096).toShortArray()))
        val rest = RATE * (IsonWithTones.LONGEST_MS + IsonWithTones.RELEASE_MS) / 1000 + 1 - slow
        alone.play(rest)
        assertTrue(largestStep(sound.play(rest)) < 2.1 * IsonTone.AMPLITUDE * 32_767 * 2 * PI * VOU / RATE)
        assertEquals(alone.play(4_096).toList(), sound.play(4_096).toList())
    }

    @Test
    fun aNewTimbreCrossesOverWithoutAJumpOrAHoleWheneverItComes() {
        val turn = Math.round(RATE / PA).toInt()
        for (from in timbres) for (to in timbres - from) {
            // Every change a little further along the ison's wave, of 179 samples: 20 of them go all around it.
            for (after in 0 until 20) {
                val sound = sound(from).also { it.play(4_096 + after * 9) }
                val before = sound.play(4_096)
                sound.changeTimbre(PA, to)
                val change = before.copyOfRange(before.size - turn, before.size) + sound.play(1_024)
                val then = sound.play(4_096)
                val which = "$from to $to after $after"
                // A rounded sample may be one off, at both ends of a step.
                assertTrue(which, largestStep(change) <= 1.02 * maxOf(largestStep(before), largestStep(then)) + 2)
                // One turn of the wave at a time, against the quieter and the louder of the two timbres.
                for (at in 0..change.size - turn step turn / 2) {
                    val level = rms(change.copyOfRange(at, at + turn))
                    assertTrue("a hole, $which", level > 0.95 * minOf(rms(before), rms(then)))
                    assertTrue("a swell, $which", level < 1.05 * maxOf(rms(before), rms(then)))
                }
            }
        }
    }

    @Test
    fun aSyllableAfterANewTimbreSoundsInItAndInStep() {
        val sound = sound("CLEAN").also { it.play(4_099) }
        sound.changeTimbre(PA, "CRYSTAL")
        sound.play(1_024)
        val alone = rms(sound.play(8_192))
        sound.start(PA)
        sound.play(1_024)
        assertEquals(2.0, rms(sound.play(8_192)) / alone, 0.01)
    }

    private companion object {
        /** [IsonStream]'s. */
        const val RATE = 44_100
        val PA = 220 * 2.0.pow(12 / 72.0)
        val VOU = 220 * 2.0.pow(22 / 72.0)
    }
}
