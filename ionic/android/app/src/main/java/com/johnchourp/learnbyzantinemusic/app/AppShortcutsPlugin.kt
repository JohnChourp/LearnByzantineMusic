package com.johnchourp.learnbyzantinemusic.app

import android.content.Intent
import android.util.Log
import androidx.core.content.pm.ShortcutInfoCompat
import androidx.core.content.pm.ShortcutManagerCompat
import androidx.core.graphics.drawable.IconCompat
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.johnchourp.learnbyzantinemusic.app.recorder.RecordingNotification
import org.json.JSONObject

/**
 * The launcher icon's long-press shortcuts (ClickUp 1amndjntq9b, PR 7), the native `res/xml/shortcuts.xml`: «Νέα
 * ηχογράφηση» and «Ίσο». They are published from the page side ([publish]) rather than declared in XML, so their
 * labels follow the language chosen in the app and their package is always this build's. Its TypeScript side is
 * `src/app/shortcuts/app-shortcuts.ts`; the iPhone's twin is `ios/App/App/AppShortcutsPlugin.swift`.
 *
 * A shortcut opens [MainActivity] with [EXTRA_SHORTCUT]; `open` hands its id to the page side, and is kept until
 * a listener takes it, as a cold start brings it before the page is there.
 */
@CapacitorPlugin(name = "AppShortcuts")
class AppShortcutsPlugin : Plugin() {

    override fun load() {
        readShortcut(activity?.intent)
    }

    override fun handleOnNewIntent(intent: Intent?) {
        super.handleOnNewIntent(intent)
        readShortcut(intent)
    }

    /** Replaces the app's shortcuts with `items` ({ id, shortLabel, longLabel }), in that order. */
    @PluginMethod
    fun publish(call: PluginCall) {
        val items = call.getArray("items")
        val shortcuts = try {
            (0 until items.length()).map { shortcut(items.getJSONObject(it), it) }
        } catch (failure: Exception) {
            Log.w(TAG, "not a list of shortcuts", failure)
            call.reject("not a list of shortcuts", failure)
            return
        }
        val published = runCatching { ShortcutManagerCompat.setDynamicShortcuts(context, shortcuts) }
            .onFailure { Log.w(TAG, "the launcher shortcuts could not be published", it) }
            .getOrDefault(false)
        call.resolve(JSObject().put("published", published))
    }

    private fun shortcut(item: JSONObject, rank: Int): ShortcutInfoCompat {
        val id = item.getString("id")
        val shortLabel = item.getString("shortLabel")
        return ShortcutInfoCompat.Builder(context, id)
            .setShortLabel(shortLabel)
            .setLongLabel(item.optString("longLabel").ifEmpty { shortLabel })
            .setIcon(IconCompat.createWithResource(context, R.mipmap.ic_launcher))
            .setIntent(
                Intent(context, MainActivity::class.java)
                    .setAction(Intent.ACTION_VIEW)
                    .putExtra(EXTRA_SHORTCUT, id),
            )
            .setRank(rank)
            .build()
    }

    /**
     * Read once, then cleared, so a recreation does not open the page again. Reopened from recents after the
     * process died, Android hands back the shortcut's original intent, extra and all: that was an old tap.
     */
    private fun readShortcut(intent: Intent?) {
        val id = intent?.getStringExtra(EXTRA_SHORTCUT) ?: return
        intent.removeExtra(EXTRA_SHORTCUT)
        if (RecordingNotification.isFreshTap(intent.flags)) notifyListeners("open", JSObject().put("id", id), true)
    }

    companion object {
        private const val TAG = "LbmAppShortcuts"
        const val EXTRA_SHORTCUT = "com.johnchourp.learnbyzantinemusic.app.SHORTCUT"
    }
}
