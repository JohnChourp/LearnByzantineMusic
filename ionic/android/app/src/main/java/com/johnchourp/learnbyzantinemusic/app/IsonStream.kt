package com.johnchourp.learnbyzantinemusic.app

import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import android.util.Log

/**
 * One ison stream for the background service (ClickUp 1amndjntq9b, PR 6b), as the native `PhthongTonePlayer`:
 * an `AudioTrack` fed by [IsonTone] on a thread of its own. A sounding ison is moved with a glide inside the same
 * stream ([retune]), so it never clicks. It asks for no audio focus: the ison may sound under a recording or another
 * app, as the native one does. Called from the service's main thread only.
 */
internal class IsonStream {
    private class Run(val track: AudioTrack, val tone: IsonTone) {
        @Volatile
        var running = true
        var thread: Thread? = null
    }

    private var run: Run? = null

    /** False when the platform would not give it a track: nothing sounds, and the caller hands the ison back. */
    fun start(frequencyHz: Double, timbre: String): Boolean {
        stop()
        return try {
            open(frequencyHz, timbre)
            true
        } catch (failure: RuntimeException) {
            Log.w(TAG, "the ison's AudioTrack could not start", failure)
            stop()
            false
        }
    }

    private fun open(frequencyHz: Double, timbre: String) {
        val minBuffer = AudioTrack.getMinBufferSize(SAMPLE_RATE, AudioFormat.CHANNEL_OUT_MONO, AudioFormat.ENCODING_PCM_16BIT)
        val track = AudioTrack.Builder()
            .setAudioAttributes(
                AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_MEDIA)
                    .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                    .build(),
            )
            .setAudioFormat(
                AudioFormat.Builder()
                    .setSampleRate(SAMPLE_RATE)
                    .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                    .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                    .build(),
            )
            .setBufferSizeInBytes(maxOf(minBuffer, 4096))
            .setTransferMode(AudioTrack.MODE_STREAM)
            .build()
        val next = Run(track, IsonTone(frequencyHz, timbre, SAMPLE_RATE))
        run = next
        // A track that will not play is released by [stop], which [start] calls on the failure.
        track.play()
        next.thread = Thread({
            val buffer = ShortArray(1024)
            while (next.running) {
                next.tone.render(buffer, 1.0)
                if (next.track.write(buffer, 0, buffer.size) < 0) {
                    if (next.running) Log.w(TAG, "the ison's AudioTrack refused a write")
                    break
                }
            }
            // A track that died (a route change can invalidate it) no longer counts as sounding: [retune] and
            // [sounding] say so, and the service starts a fresh one instead of holding a silent stream.
            next.running = false
        }, "background-ison").also { it.start() }
    }

    /** Whether a tone is being fed now: false once its track has died, as after a route change. */
    val sounding: Boolean get() = run?.running == true

    /** False when nothing sounds, its track dead included: the caller starts it instead. */
    fun retune(frequencyHz: Double): Boolean {
        val current = run?.takeIf { it.running } ?: return false
        current.tone.retune(frequencyHz)
        return true
    }

    /**
     * Stops the stream. The track is stopped first, so a blocked write returns, and released only once its thread
     * has ended, so no thread ever writes to a released track.
     */
    fun stop() {
        val current = run ?: return
        run = null
        current.running = false
        runCatching { current.track.stop() }
        current.thread?.let { thread ->
            runCatching { thread.join(1_000) }
            if (thread.isAlive) {
                Log.w(TAG, "the ison's thread did not stop; its track is left unreleased")
                return
            }
        }
        current.track.release()
    }

    private companion object {
        const val SAMPLE_RATE = 44_100
        const val TAG = "LbmBackgroundIson"
    }
}
