package com.johnchourp.learnbyzantinemusic.app;

import android.content.Context;
import android.os.Build;
import android.os.Vibrator;
import android.os.VibratorManager;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Whether this device can vibrate, for the metronome of «Δίσημος, Τρίσημος, Τετράσημος» (ClickUp 1amndjntq9b), read
 * as the native {@code DeviceBeatVibrator} reads it: the default vibrator on 31+, else the vibrator service. Without
 * one the page hides its vibration switches, so «Σιωπηλά» never leaves a metronome that neither sounds nor vibrates.
 * Its TypeScript side is {@code src/app/audio/native/device-vibrator.ts}.
 */
@CapacitorPlugin(name = "DeviceVibrator")
public class DeviceVibratorPlugin extends Plugin {
    @PluginMethod
    public void hasVibrator(PluginCall call) {
        boolean value = false;
        try {
            Vibrator vibrator;
            if (Build.VERSION.SDK_INT >= 31) {
                VibratorManager manager = getContext().getSystemService(VibratorManager.class);
                vibrator = manager == null ? null : manager.getDefaultVibrator();
            } else {
                vibrator = (Vibrator) getContext().getSystemService(Context.VIBRATOR_SERVICE);
            }
            value = vibrator != null && vibrator.hasVibrator();
        } catch (RuntimeException ignored) {
            // A vibrator service that fails counts as none: the click carries the beat.
        }
        JSObject result = new JSObject();
        result.put("value", value);
        call.resolve(result);
    }
}
