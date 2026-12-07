package com.johnchourp.learnbyzantinemusic.app

/** A beat of the metronome: the θέση is strong, the άρσεις light (native `MetronomeBeats.BeatStrength`). */
enum class BeatStrength { STRONG, LIGHT }

/**
 * How one beat is felt on a given device, the native `BeatVibration` (`lessons/ui/MetronomeVibration.kt`, ClickUp
 * `869f5x2d7`) as it is, so the metronome of the port vibrates as the native one (ClickUp 1amndjntq9b, PR 9). Chosen by
 * [BeatVibration.choose]; pure, so tested.
 */
sealed interface BeatVibration {
    /** API 26+ with amplitude control: the same short buzz at two strengths. */
    data class Amplitude(val millis: Long, val amplitude: Int) : BeatVibration

    /** API 29+ without amplitude control: the platform's own heavy click and tick. */
    data class Predefined(val effect: Effect) : BeatVibration

    /** API 26–28 without amplitude control: the strength is carried by the duration alone. */
    data class OneShot(val millis: Long) : BeatVibration

    /** API 24–25, before `VibrationEffect`: `vibrate(ms)`, strength carried by the duration. */
    data class Legacy(val millis: Long) : BeatVibration

    enum class Effect { HEAVY_CLICK, TICK }

    companion object {
        const val STRONG_MILLIS = 60L
        const val LIGHT_MILLIS = 25L
        const val STRONG_AMPLITUDE = 255
        const val LIGHT_AMPLITUDE = 90

        /**
         * The clearest strong/light difference the device offers: amplitude where it can be
         * controlled, the predefined effects on 29+, then duration.
         */
        fun choose(strength: BeatStrength, sdkInt: Int, hasAmplitudeControl: Boolean): BeatVibration {
            val strong = strength == BeatStrength.STRONG
            val millis = if (strong) STRONG_MILLIS else LIGHT_MILLIS
            return when {
                sdkInt < 26 -> Legacy(millis)
                hasAmplitudeControl -> Amplitude(millis, if (strong) STRONG_AMPLITUDE else LIGHT_AMPLITUDE)
                sdkInt >= 29 -> Predefined(if (strong) Effect.HEAVY_CLICK else Effect.TICK)
                else -> OneShot(millis)
            }
        }
    }
}
