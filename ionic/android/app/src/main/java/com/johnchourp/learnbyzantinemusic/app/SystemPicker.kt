package com.johnchourp.learnbyzantinemusic.app

import android.content.ActivityNotFoundException
import android.content.Intent
import android.os.Build
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall

/** `DocumentsContract.EXTRA_SHOW_ADVANCED`, which the SDK hides: the phone's own storage in the picker's list. */
private const val EXTRA_SHOW_ADVANCED = "android.content.extra.SHOW_ADVANCED"

/**
 * This system picker with the phone's own storage in its list. Android 7 leaves it out until «Show internal storage» is
 * chosen from the picker's menu, so it could show no folder at all, and «Οι Σημειώσεις Μου», which asks again after every
 * Back, held whoever did not know (ClickUp 1amndjnxbc1). Later versions are left as they were.
 */
internal fun Intent.showingPhoneStorage(): Intent = apply {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) putExtra(EXTRA_SHOW_ADVANCED, true)
}

/**
 * Opens a system picker whose answer goes to [callback] (ClickUp 1amndjntq9e). A phone whose file picker is missing or
 * switched off rejects [call] with `NO_PICKER`: left to Capacitor, the exception would end the app.
 */
internal fun Plugin.openPicker(call: PluginCall, intent: Intent, callback: String) {
    try {
        startActivityForResult(call, intent.showingPhoneStorage(), callback)
    } catch (missing: ActivityNotFoundException) {
        bridge.releaseCall(call)
        call.reject("This phone has no file picker", "NO_PICKER", missing)
    }
}
