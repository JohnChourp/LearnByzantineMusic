package com.johnchourp.learnbyzantinemusic.app.lectern

import android.view.KeyEvent
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** The key rules of the native `LecternPageTurnsTest` (ClickUp 1amndjntq9e, PR 4). */
class LecternKeysTest {

    private fun turn(keyCode: Int) = LecternKeys.turn(keyCode, shiftPressed = false)

    @Test
    fun `a pedal turns forward and back in every mode it can send, and so do the volume keys`() {
        listOf(
            KeyEvent.KEYCODE_PAGE_DOWN,
            KeyEvent.KEYCODE_DPAD_RIGHT,
            KeyEvent.KEYCODE_DPAD_DOWN,
            KeyEvent.KEYCODE_SPACE,
            KeyEvent.KEYCODE_VOLUME_DOWN,
        ).forEach { assertEquals("key $it", 1, turn(it)) }
        listOf(
            KeyEvent.KEYCODE_PAGE_UP,
            KeyEvent.KEYCODE_DPAD_LEFT,
            KeyEvent.KEYCODE_DPAD_UP,
            KeyEvent.KEYCODE_VOLUME_UP,
        ).forEach { assertEquals("key $it", -1, turn(it)) }
        assertEquals(-1, LecternKeys.turn(KeyEvent.KEYCODE_SPACE, shiftPressed = true))
    }

    @Test
    fun `every other key is left to the system`() {
        listOf(
            KeyEvent.KEYCODE_BACK,
            KeyEvent.KEYCODE_ENTER,
            KeyEvent.KEYCODE_TAB,
            KeyEvent.KEYCODE_VOLUME_MUTE,
            KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE,
            KeyEvent.KEYCODE_A,
            KeyEvent.KEYCODE_HOME,
        ).forEach { assertNull("key $it", turn(it)) }
    }
}
