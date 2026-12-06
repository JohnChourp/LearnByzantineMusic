package com.johnchourp.learnbyzantinemusic.app

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * The 8 Ήχοι touch-tone stream closes once silent for a while, as the native `PhthongTonePlayer` releases its track
 * on every stop (ClickUp 1amndjntq9b), but stays open through a run of touches.
 */
class TouchToneIdleCloseTest {

    @Test
    fun aShortPauseKeepsTheStreamOpen() {
        assertFalse(TouchTonePlayerPlugin.idleLongEnough(0, 48_000))
        assertFalse(TouchTonePlayerPlugin.idleLongEnough(48_000L * 4, 48_000))
    }

    @Test
    fun fiveSecondsOfSilenceCloseIt() {
        assertTrue(TouchTonePlayerPlugin.idleLongEnough(48_000L * 5, 48_000))
        assertTrue(TouchTonePlayerPlugin.idleLongEnough(44_100L * 5, 44_100))
        assertFalse(TouchTonePlayerPlugin.idleLongEnough(44_100L * 5 - 1, 44_100))
    }
}
