package com.johnchourp.learnbyzantinemusic.app

import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.text.format.DateFormat
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

/**
 * What the daily practice reminder (ClickUp 1amndjntq9c, PR 9) needs beyond `@capacitor/local-notifications`, as the
 * native `AppNotifications` and `PracticeHistoryActivity` do it:
 *
 * - [ensureChannel]: the native channel, silent. The plugin's own `createChannel` cannot turn a sound off.
 * - [openNotificationSettings]: the app's notification settings, for a reminder that cannot show.
 * - [timeFormat]: whether the phone shows times in 24 hours, for the reminder's time.
 *
 * Its TypeScript side is `src/app/practice/native/practice-reminder.ts`.
 */
@CapacitorPlugin(name = "PracticeReminder")
class PracticeReminderPlugin : Plugin() {

    /** Creates the channel, or renames it in the app's language; Android keeps whatever else the user set on it. */
    @PluginMethod
    fun ensureChannel(call: PluginCall) {
        val name = call.getString("name")
        val description = call.getString("description")
        if (name == null || description == null) {
            call.reject("A name and a description are required.")
            return
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(CHANNEL_ID, name, NotificationManager.IMPORTANCE_DEFAULT)
            channel.description = description
            channel.setShowBadge(false)
            channel.setSound(null, null)
            channel.enableVibration(false)
            context.getSystemService(NotificationManager::class.java).createNotificationChannel(channel)
        }
        call.resolve()
    }

    @PluginMethod
    fun openNotificationSettings(call: PluginCall) {
        val packageName = context.packageName
        val intent = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, packageName)
        } else {
            Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", packageName, null))
        }
        runCatching { activity.startActivity(intent) }
        call.resolve()
    }

    @PluginMethod
    fun timeFormat(call: PluginCall) {
        call.resolve(JSObject().put("is24Hour", DateFormat.is24HourFormat(context)))
    }

    companion object {
        /**
         * The native `AppNotifications.Channel.PRACTICE_REMINDER` id, so that after the update from Play (subtask 13)
         * the channel, and whatever the user set on it, stays the same. Stored for good by the system: never rename it.
         */
        const val CHANNEL_ID = "practice_reminder"
    }
}
