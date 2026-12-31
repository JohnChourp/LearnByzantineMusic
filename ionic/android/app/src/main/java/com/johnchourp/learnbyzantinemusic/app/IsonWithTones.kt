package com.johnchourp.learnbyzantinemusic.app

import kotlin.math.roundToInt

/**
 * The background ison and the tone over it, as one signal (ClickUp 1amndjnxxwj): the απήχημα over an ison that this
 * phone's service plays. From two players, a syllable on the ison's φθόγγος came out twice as strong, or the two waves
 * cancelled each other, by the moment it started. Here it goes on from where the ison's wave is. One tone at a time, as
 * the touch tones: the one before fades out under the next. The iPhone's twin is in `ios/App/App/IsonTone.swift`.
 *
 * A tone ends by itself after [LONGEST_MS]: the page that should end it may be gone, and the ison plays on for an hour.
 *
 * The service moves the ison and the page asks for the tones, each on its own thread, while a third one [render]s.
 */
internal class IsonWithTones(private val ison: IsonTone, private val timbre: String, private val sampleRate: Int) {
    /** [left]: the samples it may still sound. */
    private class Over(val tone: IsonTone, var left: Int) {
        var gain = 1.0
        var step = 0.0
    }

    private val releaseSamples = (sampleRate * RELEASE_MS / 1000).coerceAtLeast(1)
    private val longestSamples = sampleRate * LONGEST_MS / 1000
    private var current: Over? = null

    /** Every released tone fades to its end: dropping one mid-fade would click. */
    private val fading = ArrayList<Over>()

    /** Moves the ison, with a glide. */
    fun retune(frequencyHz: Double) = ison.retune(frequencyHz)

    /** Starts a tone over the ison, in the ison's own timbre. */
    @Synchronized
    fun start(frequencyHz: Double) {
        release()
        val tone = IsonTone(frequencyHz, timbre, sampleRate)
        if (tone.frequencyHz() == ison.frequencyHz()) tone.follow(ison)
        current = Over(tone, longestSamples)
    }

    /** The tone fades out, and the ison goes on alone. */
    @Synchronized
    fun release() {
        val held = current ?: return
        current = null
        held.step = held.gain / releaseSamples
        fading.add(held)
    }

    /** Writes the next [out] 16-bit samples. */
    @Synchronized
    fun render(out: ShortArray) {
        for (index in out.indices) {
            var value = ison.next()
            current?.let { if (it.left-- == 0) release() }
            current?.let { value += it.tone.next() }
            if (fading.isNotEmpty()) {
                val voices = fading.iterator()
                while (voices.hasNext()) {
                    val voice = voices.next()
                    voice.gain -= voice.step
                    if (voice.gain <= 0) voices.remove() else value += voice.tone.next() * voice.gain
                }
            }
            out[index] = (value * Short.MAX_VALUE).roundToInt()
                .coerceIn(Short.MIN_VALUE.toInt(), Short.MAX_VALUE.toInt()).toShort()
        }
    }

    companion object {
        /** The fade-out of a released tone, as the touch tones'. */
        const val RELEASE_MS = 40

        /** The longest a tone sounds: more than the longest syllable, 1.1 s in «Αργά». */
        const val LONGEST_MS = 2_000
    }
}
