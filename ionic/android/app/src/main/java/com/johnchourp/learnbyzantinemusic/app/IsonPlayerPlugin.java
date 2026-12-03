package com.johnchourp.learnbyzantinemusic.app;

import android.Manifest;
import android.content.Intent;
import android.os.Build;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

/**
 * The page's handle on {@link IsonService} (gate subtask 02, ClickUp 1amndjntq96). Its TypeScript
 * side is {@code src/app/audio/native/ison-player.ts}.
 */
@CapacitorPlugin(
        name = "IsonPlayer",
        permissions = {@Permission(alias = IsonPlayerPlugin.NOTIFICATIONS, strings = {Manifest.permission.POST_NOTIFICATIONS})})
public class IsonPlayerPlugin extends Plugin {
    static final String NOTIFICATIONS = "notifications";

    private static volatile IsonPlayerPlugin instance;

    @Override
    public void load() {
        instance = this;
    }

    @Override
    protected void handleOnDestroy() {
        if (instance == this) {
            instance = null;
        }
    }

    /** Sends an interruption to the page, if one is listening. */
    static void emit(String kind, String detail) {
        IsonPlayerPlugin plugin = instance;
        if (plugin == null) {
            return;
        }
        JSObject event = new JSObject();
        event.put("kind", kind);
        event.put("detail", detail);
        event.put("at", System.currentTimeMillis());
        plugin.notifyListeners("interruption", event);
    }

    /**
     * Android 13+ shows the service's notification, with its stop action, only once the app may post
     * notifications: ask first, then start either way (the service plays without it, just unseen).
     */
    @PluginMethod
    public void start(PluginCall call) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                && getPermissionState(NOTIFICATIONS) != PermissionState.GRANTED) {
            requestPermissionForAlias(NOTIFICATIONS, call, "startAfterNotificationPermission");
            return;
        }
        startService(call);
    }

    @PermissionCallback
    private void startAfterNotificationPermission(PluginCall call) {
        if (getPermissionState(NOTIFICATIONS) != PermissionState.GRANTED) {
            emit("notifications", "not allowed: the ison plays without its notification");
        }
        startService(call);
    }

    private void startService(PluginCall call) {
        Double frequency = call.getDouble("frequency");
        if (frequency == null || frequency <= 0 || frequency.isNaN() || frequency.isInfinite()) {
            call.reject("frequency must be a positive number");
            return;
        }
        Intent intent = new Intent(getContext(), IsonService.class)
                .setAction(IsonService.ACTION_PLAY)
                .putExtra(IsonService.EXTRA_FREQUENCY, frequency.doubleValue())
                .putExtra(IsonService.EXTRA_TIMBRE, call.getString("timbre", "SOFT"))
                .putExtra(IsonService.EXTRA_VOLUME, call.getDouble("volume", 1.0).doubleValue());
        ContextCompat.startForegroundService(getContext(), intent);
        call.resolve();
    }

    @PluginMethod
    public void retune(PluginCall call) {
        Double frequency = call.getDouble("frequency");
        if (frequency == null || frequency <= 0) {
            call.reject("frequency must be a positive number");
            return;
        }
        getContext().startService(new Intent(getContext(), IsonService.class)
                .setAction(IsonService.ACTION_RETUNE)
                .putExtra(IsonService.EXTRA_FREQUENCY, frequency.doubleValue()));
        call.resolve();
    }

    @PluginMethod
    public void stop(PluginCall call) {
        getContext().stopService(new Intent(getContext(), IsonService.class));
        call.resolve();
    }

    /** Android has no silent switch; media audio already plays as usage MEDIA. */
    @PluginMethod
    public void usePlaybackSession(PluginCall call) {
        JSObject result = new JSObject();
        result.put("category", "android:USAGE_MEDIA");
        call.resolve(result);
    }
}
