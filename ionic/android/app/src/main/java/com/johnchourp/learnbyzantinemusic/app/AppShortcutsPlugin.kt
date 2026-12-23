package com.johnchourp.learnbyzantinemusic.app

import android.content.Intent
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.annotation.CapacitorPlugin

/**
 * The launcher icon's long-press shortcuts (ClickUp 1amndjntq9b, PR 7), «Νέα ηχογράφηση» and «Ίσο». They are declared in
 * `res/xml/shortcuts.xml`, as the native ones: Android refuses to publish from code the id of a declared shortcut that
 * the user has pinned, so after the update from the native app it published none (ClickUp 1amndjntq9j). The TypeScript
 * side is `src/app/shortcuts/app-shortcuts.ts`; the iPhone's twin is `ios/App/App/AppShortcutsPlugin.swift`.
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

    /**
     * Read once, then cleared, so a recreation does not open the page again. Reopened from recents after the
     * process died, Android hands back the shortcut's original intent, extra and all: that was an old tap.
     */
    private fun readShortcut(intent: Intent?) {
        val id = intent?.getStringExtra(EXTRA_SHORTCUT) ?: return
        intent.removeExtra(EXTRA_SHORTCUT)
        if (LaunchIntents.isFresh(intent.flags)) notifyListeners("open", JSObject().put("id", id), true)
    }

    companion object {
        const val EXTRA_SHORTCUT = "com.johnchourp.learnbyzantinemusic.app.SHORTCUT"
    }
}
