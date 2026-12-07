package com.johnchourp.learnbyzantinemusic.app

import org.json.JSONArray
import org.json.JSONObject

/**
 * The notification's words, in the language the page shows (ClickUp 1amndjntq9b, PR 6b): the page sends them with
 * each request, as this shell has no strings of its own. `%1$s` stands for the mode's name or the φθόγγος held.
 */
data class IsonTexts(
    val title: String,
    val playing: String,
    val stopped: String,
    val lower: String,
    val higher: String,
    val stop: String,
    val play: String,
    val channel: String,
    val channelDescription: String,
) {
    companion object {
        /** The Greek of the native strings, should a request ever come without its words. */
        val GREEK = IsonTexts(
            title = "Ισοκράτημα · %1\$s",
            playing = "Κρατά τον φθόγγο %1\$s",
            stopped = "Σταμάτησε στον φθόγγο %1\$s",
            lower = "Φθόγγος −",
            higher = "Φθόγγος +",
            stop = "Στάση",
            play = "Αναπαραγωγή",
            channel = "Ισοκράτημα",
            channelDescription = "Το ισοκράτημα που παίζει στο παρασκήνιο, με στάση και αλλαγή φθόγγου.",
        )
    }
}

/** Fills `%1$s`, the only argument these texts have. */
fun IsonTexts.format(template: String, argument: String): String = template.replace("%1\$s", argument)

/** A request as the page sends it, and as the service hands it back to the page. */
data class BackgroundIsonCall(val request: IsonRequest, val timbre: String, val texts: IsonTexts)

object BackgroundIsonJson {
    /** Null when the page's request is not one: no mode, no choices, or an index off the list. */
    fun read(json: JSONObject): BackgroundIsonCall? {
        val modeKey = json.optString("modeKey").takeIf { it.isNotEmpty() } ?: return null
        val list = json.optJSONArray("choices") ?: return null
        val choices = (0 until list.length()).mapNotNull { i ->
            val choice = list.optJSONObject(i) ?: return@mapNotNull null
            val hz = choice.optDouble("frequencyHz", Double.NaN)
            if (hz.isNaN() || hz <= 0) null else IsonChoice(choice.optString("label"), hz)
        }
        if (choices.isEmpty() || choices.size != list.length()) return null
        val index = json.optInt("index", -1)
        if (index !in choices.indices) return null
        val baseIndex = json.optInt("baseIndex", index).takeIf { it in choices.indices } ?: index
        val request = IsonRequest(modeKey, json.optString("modeName"), choices, index, baseIndex)
        return BackgroundIsonCall(request, json.optString("timbre", "CLEAN"), readTexts(json.optJSONObject("texts")))
    }

    fun write(call: BackgroundIsonCall): JSONObject {
        val request = call.request
        val choices = JSONArray()
        request.choices.forEach { choices.put(JSONObject().put("label", it.label).put("frequencyHz", it.frequencyHz)) }
        val t = call.texts
        return JSONObject()
            .put("modeKey", request.modeKey)
            .put("modeName", request.modeName)
            .put("choices", choices)
            .put("index", request.index)
            .put("baseIndex", request.baseIndex)
            .put("timbre", call.timbre)
            .put(
                "texts",
                JSONObject()
                    .put("title", t.title)
                    .put("playing", t.playing)
                    .put("stopped", t.stopped)
                    .put("lower", t.lower)
                    .put("higher", t.higher)
                    .put("stop", t.stop)
                    .put("play", t.play)
                    .put("channel", t.channel)
                    .put("channelDescription", t.channelDescription),
            )
    }

    private fun readTexts(json: JSONObject?): IsonTexts {
        val greek = IsonTexts.GREEK
        if (json == null) return greek
        fun text(key: String, fallback: String) = json.optString(key).takeIf { it.isNotEmpty() } ?: fallback
        return IsonTexts(
            title = text("title", greek.title),
            playing = text("playing", greek.playing),
            stopped = text("stopped", greek.stopped),
            lower = text("lower", greek.lower),
            higher = text("higher", greek.higher),
            stop = text("stop", greek.stop),
            play = text("play", greek.play),
            channel = text("channel", greek.channel),
            channelDescription = text("channelDescription", greek.channelDescription),
        )
    }
}
