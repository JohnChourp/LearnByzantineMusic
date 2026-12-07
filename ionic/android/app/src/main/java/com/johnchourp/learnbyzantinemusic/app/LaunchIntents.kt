package com.johnchourp.learnbyzantinemusic.app

import android.content.Intent

/** What a launch intent of [MainActivity] says about how the app was opened. */
object LaunchIntents {
    /**
     * A tap that just happened (a notification, a launcher shortcut), not its intent handed back again: reopened
     * from recents after the process died, Android delivers the task's original intent, extras and all.
     */
    fun isFresh(intentFlags: Int): Boolean = intentFlags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY == 0
}
