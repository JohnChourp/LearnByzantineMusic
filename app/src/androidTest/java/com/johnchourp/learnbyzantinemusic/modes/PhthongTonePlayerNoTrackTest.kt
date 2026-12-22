package com.johnchourp.learnbyzantinemusic.modes

import android.media.AudioFormat
import android.media.AudioTrack
import android.os.SystemClock
import androidx.test.ext.junit.runners.AndroidJUnit4
import org.junit.After
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith

/**
 * **Scenario: Android refuses the player an `AudioTrack`** (ClickUp `1amndjnw8qx`).
 *
 * `AudioTrack.Builder.build()` then throws `UnsupportedOperationException`, and a φθόγγος, an ison or
 * «Άκου» used to close the app. Made real here by holding every track Android gives one app (40), so
 * the next one is refused. Only runs on a device or emulator: `AudioTrack` does not exist on the JVM.
 */
@RunWith(AndroidJUnit4::class)
class PhthongTonePlayerNoTrackTest {
    private companion object {
        const val SAMPLE_RATE = 44_100

        /** Far above Android's limit for one app, so a device without one ends the loop. */
        const val MOST_TRACKS = 300
        const val FREED_WITHIN_MILLIS = 5_000L
    }

    private val held = mutableListOf<AudioTrack>()
    private val player = PhthongTonePlayer()

    @After
    fun letGo() {
        player.stop()
        releaseHeld()
    }

    @Test
    fun aRefusedTrackIsSilenceAndTheNextStartSounds() {
        assertTrue("Android gave $MOST_TRACKS tracks and refused none", holdEveryTrack())
        // The player's earlier check still passes, so it is build() that refuses.
        assertTrue(minBufferSize() > 0)

        player.start(220.0)
        assertFalse("nothing should sound without a track", player.retune(247.0))

        releaseHeld()
        assertTrue("the player should sound again once tracks are free", soundsWithin(FREED_WITHIN_MILLIS))
    }

    /** True once Android refuses one more track. */
    private fun holdEveryTrack(): Boolean {
        repeat(MOST_TRACKS) {
            try {
                held += track()
            } catch (_: UnsupportedOperationException) {
                return true
            }
        }
        return false
    }

    /** Android frees a released track a little later, so the start is tried again until [millis] pass. */
    private fun soundsWithin(millis: Long): Boolean {
        val deadline = SystemClock.elapsedRealtime() + millis
        while (SystemClock.elapsedRealtime() < deadline) {
            player.start(220.0)
            if (player.retune(247.0)) return true
            SystemClock.sleep(50L)
        }
        return false
    }

    private fun releaseHeld() {
        held.forEach { it.release() }
        held.clear()
    }

    private fun minBufferSize(): Int =
        AudioTrack.getMinBufferSize(SAMPLE_RATE, AudioFormat.CHANNEL_OUT_MONO, AudioFormat.ENCODING_PCM_16BIT)

    private fun track(): AudioTrack =
        AudioTrack.Builder()
            .setAudioFormat(
                AudioFormat.Builder()
                    .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                    .setSampleRate(SAMPLE_RATE)
                    .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                    .build()
            )
            .setBufferSizeInBytes(minBufferSize())
            .build()
}
