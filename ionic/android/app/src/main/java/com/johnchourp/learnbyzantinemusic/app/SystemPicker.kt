package com.johnchourp.learnbyzantinemusic.app

import android.content.ActivityNotFoundException
import android.content.Intent
import android.os.Build
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall

/** `DocumentsContract.EXTRA_SHOW_ADVANCED`, which the SDK hides: the phone's own storage in the picker's list. */
private const val EXTRA_SHOW_ADVANCED = "android.content.extra.SHOW_ADVANCED"

/**
 * Opens a system picker whose answer goes to [callback] (ClickUp 1amndjntq9e). A phone whose file picker is missing or
 * switched off rejects [call] with `NO_PICKER`: left to Capacitor, the exception would end the app.
 *
 * Android 7's picker leaves the phone's storage out until «Show internal storage» is chosen from its menu, so it could
 * show no folder at all, and «Οι Σημειώσεις Μου», which asks again after every Back, held whoever did not know
 * (ClickUp 1amndjnxbc1). There it is asked for; later versions are left as they were.
 */
internal fun Plugin.openPicker(call: PluginCall, intent: Intent, callback: String) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) intent.putExtra(EXTRA_SHOW_ADVANCED, true)
    try {
        startActivityForResult(call, intent, callback)
    } catch (missing: ActivityNotFoundException) {
        bridge.releaseCall(call)
        call.reject("This phone has no file picker", "NO_PICKER", missing)
    }
}
