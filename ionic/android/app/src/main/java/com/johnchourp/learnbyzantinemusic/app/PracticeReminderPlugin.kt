package com.johnchourp.learnbyzantinemusic.app

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.TimePickerDialog
import android.content.DialogInterface
import android.content.Intent
import android.content.res.Configuration
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.text.format.DateFormat
import android.view.ContextThemeWrapper
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.johnchourp.learnbyzantinemusic.app.recorder.RecorderAndroid
import java.util.Locale

/**
 * What the daily practice reminder (ClickUp 1amndjntq9c, PR 9) needs beyond `@capacitor/local-notifications`, as the
 * native `AppNotifications` and `PracticeHistoryActivity` do it:
 *
 * - [ensureChannel]: the native channel, silent. The plugin's own `createChannel` cannot turn a sound off.
 * - [openNotificationSettings]: the app's notification settings, for a reminder that cannot show.
 * - [timeFormat]: whether the phone shows times in 24 hours, for the reminder's time.
 * - [pickTime]: the native «Αλλαγή ώρας» dialog.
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

    /**
     * The native `PracticeHistoryActivity.pickTime`: Android's own clock dialog, its buttons in the app's language
     * («Άκυρο / OK»), not the WebView's, whose buttons follow the phone's (ClickUp 1amndjntq9h, B-HIST-08). Answers
     * `picked` false when it closes without a time.
     */
    @PluginMethod
    fun pickTime(call: PluginCall) {
        val hour = call.getInt("hour")
        val minute = call.getInt("minute")
        if (hour == null || minute == null || hour !in 0..23 || minute !in 0..59) {
            call.reject("An hour and a minute are required.")
            return
        }
        activity.runOnUiThread {
            val language = Configuration().apply { setLocale(Locale.forLanguageTag(RecorderAndroid.languageCode(activity))) }
            // The native app's theme (`Theme.LearnByzantineMusic`): the activity's AppCompat theme lacks what the
            // platform's clock needs, and the dialog crashed with it.
            val themed = ContextThemeWrapper(activity, android.R.style.Theme_Material_Light_NoActionBar).apply {
                applyOverrideConfiguration(language)
            }
            var answered = false
            val dialog = TimePickerDialog(
                themed,
                { _, pickedHour, pickedMinute ->
                    answered = true
                    call.resolve(JSObject().put("picked", true).put("hour", pickedHour).put("minute", pickedMinute))
                },
                hour,
                minute,
                DateFormat.is24HourFormat(activity),
            )
            dialog.setOnDismissListener { if (!answered) call.resolve(JSObject().put("picked", false)) }
            dialog.show()
            // «Άκυρο / OK» as written, as on the native dialog: the wrapper keeps the activity's AppCompat attributes,
            // which put the buttons in capitals («ΆΚΥΡΟ»), seen on the phone 2026-12-17.
            listOf(DialogInterface.BUTTON_NEGATIVE, DialogInterface.BUTTON_POSITIVE).forEach {
                dialog.getButton(it)?.isAllCaps = false
            }
        }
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
