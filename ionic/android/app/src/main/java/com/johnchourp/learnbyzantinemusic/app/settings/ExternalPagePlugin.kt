package com.johnchourp.learnbyzantinemusic.app.settings

import android.content.Intent
import android.net.Uri
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

/**
 * A web page in the phone's browser (ClickUp 1amndjnwev8), as the native `SettingsActivity.openPrivacyPolicy`. A plain
 * link opens it too, but Capacitor drops the failure when no app can show it. Its TypeScript side is
 * `src/app/settings/external-page.ts`.
 */
@CapacitorPlugin(name = "ExternalPage")
class ExternalPagePlugin : Plugin() {

    /** Resolves `{ opened }`, false when nothing could start: the page then says that no browser was found. */
    @PluginMethod
    fun open(call: PluginCall) {
        val page = call.getString("url")?.let(Uri::parse)
        if (page?.scheme != "https") {
            call.reject("not an https page")
            return
        }
        activity.runOnUiThread {
            val opened = runCatching { activity.startActivity(Intent(Intent.ACTION_VIEW, page)) }.isSuccess
            call.resolve(JSObject().put("opened", opened))
        }
    }
}
