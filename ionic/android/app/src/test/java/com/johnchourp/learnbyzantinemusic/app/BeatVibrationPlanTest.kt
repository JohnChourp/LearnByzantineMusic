package com.johnchourp.learnbyzantinemusic.app

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * The native `BeatVibrationPlanTest` (ClickUp `869f5x2d7`), for the port's copy of the plan (ClickUp 1amndjntq9b):
 * amplitude where it can be controlled, the predefined effects on Android 10+, the duration otherwise.
 */
class BeatVibrationPlanTest {

    private fun strong(sdk: Int, amplitude: Boolean) = BeatVibration.choose(BeatStrength.STRONG, sdk, amplitude)
    private fun light(sdk: Int, amplitude: Boolean) = BeatVibration.choose(BeatStrength.LIGHT, sdk, amplitude)

    @Test
    fun beforeAndroid8TheDurationCarriesTheStrength() {
        listOf(24, 25).forEach { sdk ->
            val s = strong(sdk, amplitude = false) as BeatVibration.Legacy
            val l = light(sdk, amplitude = false) as BeatVibration.Legacy
            assertTrue("API $sdk", s.millis > l.millis)
            assertTrue(strong(sdk, amplitude = true) is BeatVibration.Legacy)
        }
    }

    @Test
    fun withAmplitudeControlItIsTheSameBuzzAtTwoStrengths() {
        listOf(26, 29, 34).forEach { sdk ->
            assertEquals(BeatVibration.Amplitude(60, 255), strong(sdk, amplitude = true))
            assertEquals(BeatVibration.Amplitude(25, 90), light(sdk, amplitude = true))
        }
    }

    @Test
    fun withoutAmplitudeControlAndroid10UsesThePlatformsOwnClicks() {
        listOf(29, 31, 34).forEach { sdk ->
            assertEquals(BeatVibration.Predefined(BeatVibration.Effect.HEAVY_CLICK), strong(sdk, amplitude = false))
            assertEquals(BeatVibration.Predefined(BeatVibration.Effect.TICK), light(sdk, amplitude = false))
        }
    }

    @Test
    fun withoutAmplitudeControlAndroid8And9UseTheDuration() {
        listOf(26, 27, 28).forEach { sdk ->
            val s = strong(sdk, amplitude = false) as BeatVibration.OneShot
            val l = light(sdk, amplitude = false) as BeatVibration.OneShot
            assertTrue("API $sdk", s.millis > l.millis)
        }
    }
}
