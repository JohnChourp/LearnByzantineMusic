package com.johnchourp.learnbyzantinemusic.app

import kotlin.math.sign

/** One φθόγγος the ison can hold, as the page computed it: its name and its pitch on the page's ladder. */
data class IsonChoice(val label: String, val frequencyHz: Double)

/**
 * What the page asks the background ison to hold (ClickUp 1amndjntq9b, PR 6b): the mode, «Ίσον σε…»'s choices
 * ordered by pitch, and the one held ([index]). The page computes them on its own ladder, so the pitch is exactly
 * the page's; −/+ in the notification only walk this list.
 */
data class IsonRequest(
    val modeKey: String,
    val modeName: String,
    val choices: List<IsonChoice>,
    val index: Int,
    val baseIndex: Int,
) {
    val held: IsonChoice get() = choices[index]
}

/**
 * The background ison's state and decisions, ported from the native `modes/BackgroundIson`: the service is a thin
 * shell that does what the returned [Sound] says, and every decision lives here, where a test reaches it.
 *
 * - **φθόγγος −/+** walks the choices by pitch and stays put at the ends.
 * - **It stops by itself** [maxPlayMillis] after it started sounding, so an ison left on in a pocket does not play
 *   all night; moving it does not restart the clock, stopping and playing again does. Unplugged headphones stop it
 *   too ([onBecomingNoisy]): a drone that suddenly sounds out of the loudspeaker, in church, must never happen.
 */
class BackgroundIsonState(private val maxPlayMillis: Long = MAX_PLAY_MILLIS) {

    /** What the player must do after a change. */
    enum class Sound {
        /** A fresh tone, from silence. */
        START,

        /** The sounding tone goes on in the new timbre, which a glide cannot give it, inside the same stream. */
        TIMBRE,

        /** Move the sounding tone to the new pitch, inside the same stream. */
        RETUNE,

        /** Fall silent. */
        STOP,

        /** Nothing audible changes. */
        NONE,
    }

    /** What is sounding, or null when silent. */
    var request: IsonRequest? = null
        private set

    var timbre: String = "CLEAN"
        private set

    private var startedAtMillis = 0L

    /** Sounds [request] in [timbre]. Coming out of silence starts the clock; moving a sounding ison does not. */
    fun play(request: IsonRequest, timbre: String, nowMillis: Long): Sound {
        val before = this.request
        val timbreBefore = this.timbre
        this.request = request
        this.timbre = timbre
        return when {
            before == null -> {
                startedAtMillis = nowMillis
                Sound.START
            }
            timbre != timbreBefore -> Sound.TIMBRE
            request.held.frequencyHz == before.held.frequencyHz -> Sound.NONE
            else -> Sound.RETUNE
        }
    }

    fun stop(): Sound {
        if (request == null) return Sound.NONE
        request = null
        return Sound.STOP
    }

    /** One φθόγγος up ([direction] > 0) or down (< 0); at the top or the bottom it stays where it is. */
    fun move(direction: Int): Sound {
        val current = request ?: return Sound.NONE
        val to = current.index + direction.sign
        if (direction == 0 || to !in current.choices.indices) return Sound.NONE
        request = current.copy(index = to)
        return Sound.RETUNE
    }

    /** True once the ison has been sounding for the whole allowance. */
    fun isTimeUp(nowMillis: Long): Boolean = request != null && nowMillis - startedAtMillis >= maxPlayMillis

    /** How long until [isTimeUp], or null when silent: for the one check that stops it. */
    fun millisUntilTimeUp(nowMillis: Long): Long? =
        request?.let { (startedAtMillis + maxPlayMillis - nowMillis).coerceAtLeast(0L) }

    /** The headphones came out. */
    fun onBecomingNoisy(): Sound = stop()

    companion object {
        /** An hour: longer than any practice session, short enough not to play all night. */
        const val MAX_PLAY_MILLIS = 60L * 60L * 1000L
    }
}
