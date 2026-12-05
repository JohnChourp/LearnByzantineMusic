package com.johnchourp.learnbyzantinemusic.app.player

import android.media.AudioAttributes
import android.media.MediaPlayer
import android.media.PlaybackParams
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

/**
 * The in-app player's media player (ClickUp 1amndjntq9a, PR 4a): Android's own `MediaPlayer`, as the native
 * `MediaPlayerAudio.kt`. Thin on purpose: every decision is in the TypeScript `PlayerController`, and the
 * iPhone's twin is `ios/App/App/RecordingPlayerPlugin.swift`.
 *
 * Each player has a `playerId` from TypeScript; its events (`prepared`, `error`, `completion`) carry it, so a late
 * event of a released player is told apart. Every call runs on the main thread, where the players are created, so
 * their callbacks arrive there too.
 *
 * - Speed and pitch through `PlaybackParams`, which stretches time without moving the pitch. **A non-zero speed
 *   also starts a paused player**: the controller only sets it when it means to play.
 * - Seeks are frame-accurate (`SEEK_CLOSEST`) from Android 8.
 */
@CapacitorPlugin(name = "RecordingPlayer")
class RecordingPlayerPlugin : Plugin() {
    private val main = Handler(Looper.getMainLooper())
    private val players = HashMap<String, MediaPlayer>()

    override fun handleOnDestroy() {
        main.post { players.keys.toList().forEach(::releasePlayer) }
        super.handleOnDestroy()
    }

    @PluginMethod
    fun prepare(call: PluginCall) = onMain(call) { id ->
        val uri = call.getString("uri")?.takeIf { it.isNotBlank() }?.let(Uri::parse)
            ?: return@onMain call.reject("A uri is missing", "BAD_ARGUMENTS")
        releasePlayer(id)
        val created = MediaPlayer()
        players[id] = created
        try {
            created.setAudioAttributes(
                AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_MEDIA)
                    .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                    .build(),
            )
            created.setOnPreparedListener { event("prepared", id, it.duration) }
            created.setOnErrorListener { _, _, _ ->
                event("error", id)
                true
            }
            created.setOnCompletionListener { event("completion", id) }
            created.setDataSource(context, uri)
            created.prepareAsync()
        } catch (failure: Exception) {
            // A file the device cannot open reports an error, as one it cannot decode does.
            event("error", id)
        }
        call.resolve()
    }

    @PluginMethod
    fun start(call: PluginCall) = withPlayer(call) { player ->
        player.start()
        call.resolve()
    }

    @PluginMethod
    fun pause(call: PluginCall) = withPlayer(call) { player ->
        if (player.isPlaying) player.pause()
        call.resolve()
    }

    @PluginMethod
    fun seekTo(call: PluginCall) = withPlayer(call) { player ->
        val position = call.getInt("positionMs") ?: 0
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            player.seekTo(position.toLong(), MediaPlayer.SEEK_CLOSEST)
        } else {
            player.seekTo(position)
        }
        call.resolve()
    }

    @PluginMethod
    fun setTuning(call: PluginCall) = withPlayer(call) { player ->
        val speed = call.getFloat("speed") ?: 1f
        val pitch = call.getFloat("pitchRatio") ?: 1f
        val applied = runCatching { player.playbackParams = PlaybackParams().setSpeed(speed).setPitch(pitch) }.isSuccess
        call.resolve(JSObject().put("applied", applied))
    }

    @PluginMethod
    fun position(call: PluginCall) = withPlayer(call) { player ->
        call.resolve(JSObject().put("positionMs", runCatching { player.currentPosition }.getOrDefault(0)))
    }

    @PluginMethod
    fun release(call: PluginCall) = onMain(call) { id ->
        releasePlayer(id)
        call.resolve()
    }

    private fun event(name: String, id: String, durationMs: Int? = null) {
        val data = JSObject().put("playerId", id)
        if (durationMs != null) data.put("durationMs", durationMs)
        notifyListeners(name, data)
    }

    private fun releasePlayer(id: String) {
        val player = players.remove(id) ?: return
        player.setOnPreparedListener(null)
        player.setOnErrorListener(null)
        player.setOnCompletionListener(null)
        runCatching { player.release() }
    }

    private fun onMain(call: PluginCall, body: (String) -> Unit) {
        val id = call.getString("playerId")
        if (id.isNullOrBlank()) {
            call.reject("A playerId is missing", "BAD_ARGUMENTS")
            return
        }
        main.post {
            try {
                body(id)
            } catch (error: Exception) {
                call.reject(error.message ?: "RecordingPlayer failed", error)
            }
        }
    }

    /**
     * A call on a released or unknown player is not an error: the TypeScript side may be one step behind. It gets no
     * `positionMs`, and keeps the last one it read.
     */
    private fun withPlayer(call: PluginCall, body: (MediaPlayer) -> Unit) = onMain(call) { id ->
        val player = players[id]
        if (player == null) call.resolve(JSObject().put("applied", false)) else body(player)
    }
}
