package com.johnchourp.learnbyzantinemusic.app.recorder

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationChannelCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import com.johnchourp.learnbyzantinemusic.app.R
import java.util.Locale

/**
 * What the native app's `RecordingsPrefs`, `AppLanguage` and `AppNotifications` gave the recorder, read from where
 * the Ionic app keeps it (ClickUp 1amndjntq9a).
 *
 * - The folder and the format are the keys of `lbm_device` (`app-prefs.ts`, DEVICE_GROUP), which the TypeScript side
 *   writes; here they are only read, at save time.
 * - The language is `app_language_code` of Capacitor's `CapacitorStorage`. The notification and the toast are Android
 *   strings (Greek by default, `values-en`), so a save that ends after the WebView is gone still speaks it.
 */
object RecorderAndroid {
    private const val DEVICE_PREFS = "lbm_device"
    private const val KEY_FOLDER_TREE_URI = "recordings_folder_tree_uri"
    private const val KEY_OUTPUT_FORMAT = "recordings_output_format"
    private const val CAPACITOR_PREFS = "CapacitorStorage"
    private const val KEY_LANGUAGE = "app_language_code"

    const val RECORDING_NOTIFICATION_ID = 1
    const val RECORDING_CHANNEL_ID = "recording"

    fun folderUri(context: Context): Uri? {
        val raw = context.getSharedPreferences(DEVICE_PREFS, Context.MODE_PRIVATE)
            .getString(KEY_FOLDER_TREE_URI, null)
            ?.takeIf { it.isNotBlank() }
            ?: return null
        return runCatching { Uri.parse(raw) }.getOrNull()
    }

    fun selectedFormat(context: Context): RecordingFormatOption =
        RecordingFormatOption.forRecording(
            context.getSharedPreferences(DEVICE_PREFS, Context.MODE_PRIVATE).getString(KEY_OUTPUT_FORMAT, null),
        )

    /** `el` unless the app is set to English, as the native `AppLanguage`. */
    fun languageCode(context: Context): String =
        if (context.getSharedPreferences(CAPACITOR_PREFS, Context.MODE_PRIVATE).getString(KEY_LANGUAGE, null) == "en") {
            "en"
        } else {
            "el"
        }

    /** [base] with the app's language, for its strings; unlike the native one it leaves the default locale alone. */
    fun localized(base: Context): Context {
        val configuration = Configuration(base.resources.configuration)
        configuration.setLocale(Locale.forLanguageTag(languageCode(base)))
        return base.createConfigurationContext(configuration)
    }

    fun ensureChannel(context: Context) {
        val localized = localized(context)
        NotificationManagerCompat.from(context).createNotificationChannel(
            NotificationChannelCompat.Builder(RECORDING_CHANNEL_ID, NotificationManagerCompat.IMPORTANCE_LOW)
                .setName(localized.getString(R.string.recordings_notification_channel_name))
                .setDescription(localized.getString(R.string.recordings_notification_channel_description))
                .setSound(null, null)
                .setVibrationEnabled(false)
                .setShowBadge(false)
                .build(),
        )
    }

    /** Whether a notification would be shown: the Android 13+ permission, and notifications on for the app. */
    fun canPost(context: Context): Boolean {
        val granted = Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU ||
            ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) ==
            PackageManager.PERMISSION_GRANTED
        return granted && NotificationManagerCompat.from(context).areNotificationsEnabled()
    }
}
