package com.johnchourp.learnbyzantinemusic.modes

import android.media.AudioFormat
import android.media.AudioTrack
import android.os.SystemClock
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import com.johnchourp.learnbyzantinemusic.music.Mode
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.async
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeoutOrNull
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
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
        const val WITHIN_MILLIS = 5_000L
        const val STEADY_REFUSALS = 10
        const val RETRY_MILLIS = 50L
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

        assertFalse("start() should say that nothing sounds", player.start(220.0))
        assertFalse("nothing should sound without a track", player.retune(247.0))

        releaseHeld()
        assertTrue("the player should sound again once tracks are free", soundsWithin(WITHIN_MILLIS))
        assertTrue(player.retune(247.0))
    }

    /** The background ison goes back to the page: no notification may say «playing» over silence. */
    @Test
    fun aRefusedBackgroundIsonIsHandedBackToThePage() {
        val instrumentation = InstrumentationRegistry.getInstrumentation()
        val request = IsonDrone.Request(Mode.FIRST, baseShiftMoria = 0)
        // A visible page: Android lets only a visible app start the service.
        ActivityScenario.launch(EightModesActivity::class.java).use {
            assertTrue("Android gave $MOST_TRACKS tracks and refused none", holdEveryTrack())
            val refused = runBlocking {
                val next = async(start = CoroutineStart.UNDISPATCHED) {
                    withTimeoutOrNull(WITHIN_MILLIS) { IsonPlaybackService.refused.first() }
                }
                assertTrue(IsonPlaybackService.play(instrumentation.targetContext, request, ToneTimbre.CLEAN))
                next.await()
            }
            instrumentation.waitForIdleSync()
            val shownAsPlaying = IsonPlaybackService.playing.value
            IsonPlaybackService.stop(instrumentation.targetContext)
            assertEquals("the service should hand the ison back", request, refused)
            assertNull("nothing sounds, so nothing is «playing»", shownAsPlaying)
        }
    }

    /**
     * True once Android refuses one more track and keeps refusing: the tracks an earlier test let go
     * are freed a little later, and one freed now would let the player sound.
     */
    private fun holdEveryTrack(): Boolean {
        var refusals = 0
        while (held.size < MOST_TRACKS && refusals < STEADY_REFUSALS) {
            try {
                held += track()
                refusals = 0
            } catch (_: UnsupportedOperationException) {
                refusals++
                SystemClock.sleep(RETRY_MILLIS)
            }
        }
        return refusals == STEADY_REFUSALS
    }

    /** Android frees a released track a little later, so the start is tried again until [millis] pass. */
    private fun soundsWithin(millis: Long): Boolean {
        val deadline = SystemClock.elapsedRealtime() + millis
        while (SystemClock.elapsedRealtime() < deadline) {
            if (player.start(220.0)) return true
            SystemClock.sleep(RETRY_MILLIS)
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
