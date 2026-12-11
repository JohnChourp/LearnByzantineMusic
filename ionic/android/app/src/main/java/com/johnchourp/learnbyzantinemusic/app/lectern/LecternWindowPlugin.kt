package com.johnchourp.learnbyzantinemusic.app.lectern

import android.content.pm.ActivityInfo
import android.view.KeyEvent
import android.view.WindowManager
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

/**
 * What the lectern's reader asks of the window (ClickUp 1amndjntq9e, PR 4), as the native `LecternReaderActivity`. Its
 * TypeScript side is `src/app/lectern/lectern-window-plugin.ts`.
 *
 * - The screen stays on, and turns any way the user holds it unless they locked rotation. Every other page is portrait.
 * - The page-turn keys are taken before the system, so they neither change the volume nor move the focus.
 */
@CapacitorPlugin(name = "LecternWindow")
class LecternWindowPlugin : Plugin() {

    /** Touched only on the main thread. */
    private var takesKeys = false

    @PluginMethod
    fun set(call: PluginCall) {
        val reading = call.getBoolean("reading", false) == true
        val keys = call.getBoolean("keys", false) == true
        activity.runOnUiThread {
            takesKeys = keys
            val keepOn = WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
            if (reading) activity.window.addFlags(keepOn) else activity.window.clearFlags(keepOn)
            activity.requestedOrientation =
                if (reading) ActivityInfo.SCREEN_ORIENTATION_FULL_USER else ActivityInfo.SCREEN_ORIENTATION_PORTRAIT
            call.resolve()
        }
    }

    /** From `MainActivity`: whether the reader takes this key, whole: its press, its repeats and its release. */
    fun takes(event: KeyEvent): Boolean {
        if (!takesKeys) return false
        val turn = LecternKeys.turn(event.keyCode, event.isShiftPressed) ?: return false
        // A held key turns one page, not a page per repeat.
        if (event.action == KeyEvent.ACTION_DOWN && event.repeatCount == 0) {
            notifyListeners("turn", JSObject().put("by", turn))
        }
        return true
    }
}
