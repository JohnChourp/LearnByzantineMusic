package com.johnchourp.learnbyzantinemusic.app

import android.Manifest
import android.content.Intent
import android.os.Build
import com.getcapacitor.JSObject
import com.getcapacitor.PermissionState
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.getcapacitor.annotation.Permission
import com.getcapacitor.annotation.PermissionCallback
import org.json.JSONObject

/**
 * The «8 Ήχοι» page's handle on [BackgroundIsonService] (ClickUp 1amndjntq9b, PR 6b). Its TypeScript side is
 * `src/app/audio/native/background-ison.ts`; the iPhone's twin is `ios/App/App/BackgroundIsonPlugin.swift`.
 *
 * Events: `change` (what sounds now, or null, after every change, the notification's included), `refused` (the
 * platform would not let it play: the page plays the ison itself) and `open` (the notification opened the app, to
 * the page, perhaps to sound the ison again). `open` is kept until a listener takes it, as it may come before the
 * page is there.
 */
@CapacitorPlugin(
    name = "BackgroundIson",
    permissions = [Permission(alias = BackgroundIsonPlugin.NOTIFICATIONS, strings = [Manifest.permission.POST_NOTIFICATIONS])],
)
class BackgroundIsonPlugin : Plugin(), BackgroundIsonService.Listener {

    override fun load() {
        BackgroundIsonService.listener = this
        readOpen(activity?.intent)
    }

    override fun handleOnNewIntent(intent: Intent?) {
        super.handleOnNewIntent(intent)
        readOpen(intent)
    }

    override fun handleOnDestroy() {
        if (BackgroundIsonService.listener === this) BackgroundIsonService.listener = null
        super.handleOnDestroy()
    }

    /** Starts the ison or moves it; `started` false when the service could not even start. */
    @PluginMethod
    fun play(call: PluginCall) {
        val data = JSONObject(call.data.toString())
        if (BackgroundIsonJson.read(data) == null) {
            call.reject("not a background ison request")
            return
        }
        call.resolve(JSObject().put("started", BackgroundIsonService.play(context, data)))
    }

    @PluginMethod
    fun stop(call: PluginCall) {
        BackgroundIsonService.stop(context)
        call.resolve()
    }

    @PluginMethod
    fun forget(call: PluginCall) {
        BackgroundIsonService.forget(context)
        call.resolve()
    }

    /**
     * A tone of the απήχημα over the sounding ison, in its own stream, so that the two never cancel each other (ClickUp
     * 1amndjnxxwj). `heardInMs` is null when no ison sounds, and the page then plays it elsewhere.
     */
    @PluginMethod
    fun tone(call: PluginCall) {
        val frequency = call.getDouble("frequency")
        if (frequency == null || !frequency.isFinite() || frequency <= 0) {
            call.reject("frequency must be a positive number")
            return
        }
        call.resolve(JSObject().put("heardInMs", BackgroundIsonService.tone(frequency) ?: JSONObject.NULL))
    }

    @PluginMethod
    fun endTone(call: PluginCall) {
        BackgroundIsonService.endTone()
        call.resolve()
    }

    @PluginMethod
    fun current(call: PluginCall) {
        call.resolve(JSObject().put("playing", toJs(BackgroundIsonService.playing)))
    }

    /**
     * Android 13+: asks to show the ison's notification. The page asks once per install; a «no» only hides the
     * notification, and the ison plays either way.
     */
    @PluginMethod
    fun askNotifications(call: PluginCall) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU || getPermissionState(NOTIFICATIONS) == PermissionState.GRANTED) {
            call.resolve(JSObject().put("granted", true))
            return
        }
        requestPermissionForAlias(NOTIFICATIONS, call, "notificationsAnswered")
    }

    @PermissionCallback
    private fun notificationsAnswered(call: PluginCall) {
        call.resolve(JSObject().put("granted", getPermissionState(NOTIFICATIONS) == PermissionState.GRANTED))
    }

    override fun changed(playing: BackgroundIsonCall?) {
        notifyListeners("change", JSObject().put("playing", toJs(playing)))
    }

    override fun refused() {
        notifyListeners("refused", JSObject())
    }

    /**
     * The notification's way in: read once, then cleared, so a recreation does not open the page again. Reopened
     * from recents after the process died, Android hands back the tap's original intent: that was an old tap.
     */
    private fun readOpen(intent: Intent?) {
        val modeKey = intent?.getStringExtra(BackgroundIsonService.EXTRA_OPEN_MODE) ?: return
        val event = JSObject()
            .put("modeKey", modeKey)
            .put("index", intent.getIntExtra(BackgroundIsonService.EXTRA_OPEN_INDEX, -1))
            .put("play", intent.getBooleanExtra(BackgroundIsonService.EXTRA_OPEN_PLAY, false))
        intent.removeExtra(BackgroundIsonService.EXTRA_OPEN_MODE)
        intent.removeExtra(BackgroundIsonService.EXTRA_OPEN_INDEX)
        intent.removeExtra(BackgroundIsonService.EXTRA_OPEN_PLAY)
        if (LaunchIntents.isFresh(intent.flags)) notifyListeners("open", event, true)
    }

    private fun toJs(call: BackgroundIsonCall?): Any =
        call?.let { JSObject.fromJSONObject(BackgroundIsonJson.write(it)) } ?: JSONObject.NULL

    companion object {
        const val NOTIFICATIONS = "notifications"
    }
}
