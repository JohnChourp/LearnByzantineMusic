package com.johnchourp.learnbyzantinemusic.app

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * The 8 Ήχοι touch-tone track pauses once silent for a while, so nothing plays between tones, as the native
 * `PhthongTonePlayer` holds no track then (ClickUp 1amndjntq9b), but keeps playing through a run of touches.
 */
class TouchToneIdleCloseTest {

    @Test
    fun aShortPauseKeepsItPlaying() {
        assertFalse(TouchTonePlayerPlugin.idleLongEnough(0, 48_000))
        assertFalse(TouchTonePlayerPlugin.idleLongEnough(48_000L * 4, 48_000))
    }

    @Test
    fun fiveSecondsOfSilencePauseIt() {
        assertTrue(TouchTonePlayerPlugin.idleLongEnough(48_000L * 5, 48_000))
        assertTrue(TouchTonePlayerPlugin.idleLongEnough(44_100L * 5, 44_100))
        assertFalse(TouchTonePlayerPlugin.idleLongEnough(44_100L * 5 - 1, 44_100))
    }
}
