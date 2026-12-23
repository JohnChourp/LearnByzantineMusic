package com.johnchourp.learnbyzantinemusic.app

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.view.HapticFeedbackConstants
import androidx.annotation.RequiresApi
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

/**
 * The metronome's vibration for «Δίσημος, Τρίσημος, Τετράσημος» (ClickUp 1amndjntq9b), the native
 * `DeviceBeatVibrator`: the default vibrator on 31+, else the vibrator service.
 *
 * - [hasVibrator]: without one the page hides its vibration switches, so «Σιωπηλά» never leaves a metronome that
 *   neither sounds nor vibrates.
 * - [pulse]: one beat, as [BeatVibration.choose] picks it for this device (PR 9: the same pulses as native, not
 *   `@capacitor/haptics`' patterns). Without the `VIBRATE` permission, the WebView's haptic feedback takes over.
 *
 * Every call is guarded: a vibrator that fails is a missed pulse, never a broken lesson. Its TypeScript side is
 * `src/app/audio/native/device-vibrator.ts`.
 */
@CapacitorPlugin(name = "DeviceVibrator")
class DeviceVibratorPlugin : Plugin() {

    private val vibrator: Vibrator? by lazy {
        runCatching {
            if (Build.VERSION.SDK_INT >= 31) {
                context.getSystemService(VibratorManager::class.java)?.defaultVibrator
            } else {
                @Suppress("DEPRECATION")
                context.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
            }
        }.getOrNull()
    }

    private val available: Boolean by lazy { runCatching { vibrator?.hasVibrator() == true }.getOrDefault(false) }

    private val amplitudeControl: Boolean by lazy {
        Build.VERSION.SDK_INT >= 26 && runCatching { vibrator?.hasAmplitudeControl() == true }.getOrDefault(false)
    }

    private var permitted: Boolean? = null

    @PluginMethod
    fun hasVibrator(call: PluginCall) {
        call.resolve(JSObject().put("value", available))
    }

    @PluginMethod
    fun pulse(call: PluginCall) {
        pulse(if (call.getBoolean("strong", false) == true) BeatStrength.STRONG else BeatStrength.LIGHT)
        call.resolve()
    }

    private fun pulse(strength: BeatStrength) {
        val vibrator = vibrator ?: return
        if (!available) return
        val allowed = permitted
            ?: (context.checkSelfPermission(Manifest.permission.VIBRATE) == PackageManager.PERMISSION_GRANTED)
                .also { permitted = it }
        if (!allowed) {
            hapticFallback(strength)
            return
        }
        try {
            when (val plan = BeatVibration.choose(strength, Build.VERSION.SDK_INT, amplitudeControl)) {
                is BeatVibration.Legacy -> legacy(vibrator, plan.millis)
                else -> if (Build.VERSION.SDK_INT >= 26) effect(vibrator, plan)
            }
        } catch (_: SecurityException) {
            permitted = false
            hapticFallback(strength)
        } catch (_: RuntimeException) {
            // A vibrator service that fails is a missed pulse, never a crashed lesson.
        }
    }

    @Suppress("DEPRECATION")
    private fun legacy(vibrator: Vibrator, millis: Long) = vibrator.vibrate(millis)

    @RequiresApi(26)
    private fun effect(vibrator: Vibrator, plan: BeatVibration) {
        val effect = when (plan) {
            is BeatVibration.Amplitude -> VibrationEffect.createOneShot(plan.millis, plan.amplitude)
            is BeatVibration.OneShot -> VibrationEffect.createOneShot(plan.millis, VibrationEffect.DEFAULT_AMPLITUDE)
            is BeatVibration.Predefined -> if (Build.VERSION.SDK_INT >= 29) VibrationEffect.createPredefined(predefined(plan.effect)) else return
            is BeatVibration.Legacy -> return
        }
        vibrator.vibrate(effect)
    }

    /**
     * The effect's number, not the `VibrationEffect`: Capacitor reads the signature of every plugin method as the app
     * opens, and Android 7, which does not have that class, then closes the app (ClickUp 1amndjnxbc1).
     */
    @RequiresApi(29)
    private fun predefined(effect: BeatVibration.Effect): Int = when (effect) {
        BeatVibration.Effect.HEAVY_CLICK -> VibrationEffect.EFFECT_HEAVY_CLICK
        BeatVibration.Effect.TICK -> VibrationEffect.EFFECT_TICK
    }

    private fun hapticFallback(strength: BeatStrength) {
        val view = bridge?.webView ?: return
        view.post {
            runCatching {
                view.performHapticFeedback(
                    if (strength == BeatStrength.STRONG) HapticFeedbackConstants.LONG_PRESS else HapticFeedbackConstants.KEYBOARD_TAP,
                )
            }
        }
    }
}
