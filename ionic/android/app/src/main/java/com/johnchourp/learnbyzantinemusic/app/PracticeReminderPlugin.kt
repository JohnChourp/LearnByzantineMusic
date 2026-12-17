package com.johnchourp.learnbyzantinemusic.app

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.TimePickerDialog
import android.content.Context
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

    /** Closes the clock dialog of [pickTime] that is open, answering its call; null when none is. */
    private var closePicker: (() -> Unit)? = null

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
            closePicker?.invoke()
            val dark = appThemeIsDark()
            val language = Configuration().apply {
                setLocale(Locale.forLanguageTag(RecorderAndroid.languageCode(activity)))
                // The native `BaseActivity` sets the night flag from the app's own theme, not the device's.
                uiMode = if (dark) Configuration.UI_MODE_NIGHT_YES else Configuration.UI_MODE_NIGHT_NO
            }
            // The native app's theme (`Theme.LearnByzantineMusic`, its `values-night` when the app is dark): the
            // activity's AppCompat theme lacks what the platform's clock needs, and the dialog crashed with it.
            val theme =
                if (dark) android.R.style.Theme_Material_NoActionBar else android.R.style.Theme_Material_Light_NoActionBar
            val themed = ContextThemeWrapper(activity, theme).apply { applyOverrideConfiguration(language) }
            var answered = false
            fun answer(result: JSObject) {
                if (answered) return
                answered = true
                call.resolve(result)
            }
            val dialog = TimePickerDialog(
                themed,
                { _, pickedHour, pickedMinute ->
                    answer(JSObject().put("picked", true).put("hour", pickedHour).put("minute", pickedMinute))
                },
                hour,
                minute,
                DateFormat.is24HourFormat(activity),
            )
            dialog.setOnDismissListener {
                closePicker = null
                answer(JSObject().put("picked", false))
            }
            // A window that goes with its activity calls no dismiss listener: the call is answered here instead.
            closePicker = {
                answer(JSObject().put("picked", false))
                dialog.dismiss()
            }
            dialog.show()
            // «Άκυρο / OK» as written, as on the native dialog: the wrapper keeps the activity's AppCompat attributes,
            // which put the buttons in capitals («ΆΚΥΡΟ»), seen on the phone 2026-12-17.
            listOf(DialogInterface.BUTTON_NEGATIVE, DialogInterface.BUTTON_POSITIVE).forEach {
                dialog.getButton(it)?.isAllCaps = false
            }
        }
    }

    override fun handleOnDestroy() {
        closePicker?.invoke()
        closePicker = null
        super.handleOnDestroy()
    }

    /**
     * The app's own theme is dark (`app-theme.ts`: `app_theme_mode`, dark or high contrast, as the native
     * `AppThemeMode.isDark`). `system`, stored by native v1.16.0–v1.17.3 and not yet replaced, is the device's.
     */
    private fun appThemeIsDark(): Boolean =
        when (context.getSharedPreferences(SETTINGS_PREFS, Context.MODE_PRIVATE).getString(KEY_THEME_MODE, null)) {
            "dark", "high_contrast" -> true
            "system" ->
                (context.resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK) ==
                    Configuration.UI_MODE_NIGHT_YES
            else -> false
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

        /** The settings file (`app-prefs.ts` SETTINGS_GROUP) and its theme key (`app-theme.ts` THEME_MODE_KEY). */
        private const val SETTINGS_PREFS = "CapacitorStorage"
        private const val KEY_THEME_MODE = "app_theme_mode"
    }
}
