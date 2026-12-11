package com.johnchourp.learnbyzantinemusic.app.lectern

import android.view.KeyEvent

/**
 * The keys that turn a page of the lectern's reader (ClickUp 1amndjntq9e, PR 4), the key rules of the native
 * `LecternPageTurns`. A Bluetooth page-turner pedal is a keyboard: depending on its mode it sends the arrows, Page
 * Up/Down, the space bar or the volume keys. The taps and the swipes are in `src/app/logic/lectern/page-turns.ts`.
 */
internal object LecternKeys {

    /** 1 for the next page, -1 for the one before, null for a key that is not the reader's. */
    fun turn(keyCode: Int, shiftPressed: Boolean): Int? = when (keyCode) {
        KeyEvent.KEYCODE_PAGE_DOWN,
        KeyEvent.KEYCODE_DPAD_RIGHT,
        KeyEvent.KEYCODE_DPAD_DOWN,
        KeyEvent.KEYCODE_VOLUME_DOWN,
        -> 1

        KeyEvent.KEYCODE_PAGE_UP,
        KeyEvent.KEYCODE_DPAD_LEFT,
        KeyEvent.KEYCODE_DPAD_UP,
        KeyEvent.KEYCODE_VOLUME_UP,
        -> -1

        KeyEvent.KEYCODE_SPACE -> if (shiftPressed) -1 else 1
        else -> null
    }
}
