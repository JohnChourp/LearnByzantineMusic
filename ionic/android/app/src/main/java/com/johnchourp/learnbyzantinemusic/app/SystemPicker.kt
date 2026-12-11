package com.johnchourp.learnbyzantinemusic.app

import android.content.ActivityNotFoundException
import android.content.Intent
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall

/**
 * Opens a system picker whose answer goes to [callback] (ClickUp 1amndjntq9e). A phone whose file picker is missing or
 * switched off rejects [call] with `NO_PICKER`: left to Capacitor, the exception would end the app.
 */
internal fun Plugin.openPicker(call: PluginCall, intent: Intent, callback: String) {
    try {
        startActivityForResult(call, intent, callback)
    } catch (missing: ActivityNotFoundException) {
        bridge.releaseCall(call)
        call.reject("This phone has no file picker", "NO_PICKER", missing)
    }
}
