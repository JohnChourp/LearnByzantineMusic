package com.johnchourp.learnbyzantinemusic.fixtures

import com.johnchourp.learnbyzantinemusic.voice.VoiceRangeAdvisor
import com.johnchourp.learnbyzantinemusic.voice.VoiceRangeTest
import java.util.Random

/**
 * The voice fixtures (ClickUp `1amndjntq9c`, 08): «Βρες τη φωνή σου». They cover the advice from a comfortable
 * range, the note a singer held, and the test's steps walked with no microphone. Ranges and detections come from a
 * seeded [Random], so the same cases come out on every run.
 */
internal object VoiceFixtures {

    fun range(): Map<String, Any> = linkedMapOf(
        "constants" to listOf(
            VoiceRangeAdvisor.BASE_FRACTION,
            VoiceRangeAdvisor.LOWEST_HEARD_HZ,
            VoiceRangeAdvisor.HIGHEST_HEARD_HZ,
            VoiceRangeAdvisor.MIN_SAMPLES,
            VoiceRangeAdvisor.MAX_SAMPLES,
            VoiceRangeAdvisor.anchorMoria,
        ),
        "advice" to advice(),
        "held" to held(),
        "walks" to walks(),
    )

    /** `[lowestHz, highestHz, globalShiftMoria, octaves]`: the whole advice, as the page reads it. */
    private fun adviceRow(advice: VoiceRangeAdvisor.Advice?): List<Any>? =
        advice?.let { listOf(it.lowestHz, it.highestHz, it.globalShiftMoria, it.octaves) }

    /**
     * `[lowestHz, highestHz, advice]`, the advice null when it is not a range: every pair of 11 pitches (the edges of
     * what can be heard and a few in the middle), then 400 seeded ranges.
     */
    private fun advice(): List<List<Any?>> {
        val pitches = listOf(60.0, 69.99, 70.0, 70.01, 98.0, 220.0, 440.0, 1199.99, 1200.0, 1200.01, 1500.0)
        val random = Random(81)
        val drawn = List(400) {
            val low = 65.0 + random.nextDouble() * 500.0
            listOf(low, low * StrictMath.pow(2.0, random.nextDouble() * 2.6 - 0.15))
        }
        return (pitches.flatMap { low -> pitches.map { high -> listOf(low, high) } } + drawn).map { (low, high) ->
            listOf(low, high, adviceRow(VoiceRangeAdvisor.advise(low, high)))
        }
    }

    /** `[heardHz, heldPitchHz]`: a slide into the note, the note, stray octaves and what cannot be heard. */
    private fun held(): List<List<Any?>> {
        val random = Random(82)
        return List(80) {
            val note = 80.0 + random.nextDouble() * 1000.0
            val heard = List(random.nextInt(130)) {
                when (random.nextInt(10)) {
                    0 -> note * 2.0
                    1 -> if (random.nextBoolean()) 30.0 else 1500.0
                    2 -> note * (0.8 + random.nextDouble() * 0.2)
                    else -> note * (1.0 + (random.nextDouble() - 0.5) * 0.02)
                }
            }
            listOf(heard, VoiceRangeAdvisor.heldPitchHz(heard))
        }
    }

    /**
     * The test's steps, walked by seeded taps and detections. Each walk is a list of
     * `[action, frequencyHz, step, heardCount, lastHeardHz, lowestHz, advice, listening, canFinishStep]`, the state
     * after the action, with `advice` as above. Pitches are drawn with [StrictMath.pow], so a re-export on another
     * JVM draws the same pitches.
     */
    private fun walks(): List<List<List<Any?>>> {
        val random = Random(83)
        return List(40) {
            var test = VoiceRangeTest()
            val note = 80.0 + random.nextDouble() * 800.0
            // One walk in four starts at once and then rarely taps, so a step hears past
            // [VoiceRangeAdvisor.MAX_SAMPLES].
            val taps = if (random.nextInt(4) == 0) 200 else 20
            List(random.nextInt(160)) { index ->
                val roll = random.nextInt(taps)
                val action = when {
                    roll == 0 || (index == 0 && taps > 20) -> "start"
                    roll < 3 -> "finish"
                    else -> "hear"
                }
                val frequency: Double? = when {
                    action != "hear" -> null
                    roll == 3 -> null
                    roll == 4 -> if (random.nextBoolean()) 40.0 else 1300.0
                    else -> note * StrictMath.pow(2.0, random.nextDouble() * 2.0 - 0.5)
                }
                test = when (action) {
                    "start" -> test.start()
                    "finish" -> test.finishStep()
                    else -> test.hear(frequency)
                }
                listOf(
                    action,
                    frequency,
                    test.step.name,
                    test.heardHz.size,
                    test.heardHz.lastOrNull(),
                    test.lowestHz,
                    adviceRow(test.advice),
                    test.listening,
                    test.canFinishStep,
                )
            }
        }
    }
}
