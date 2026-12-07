package com.johnchourp.learnbyzantinemusic.app

import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** The request the page sends the background ison, and the way it comes back (ClickUp 1amndjntq9b, PR 6b). */
class BackgroundIsonJsonTest {

    private fun page(index: Int = 1): JSONObject =
        JSONObject()
            .put("modeKey", "first")
            .put("modeName", "Α΄")
            .put(
                "choices",
                JSONArray()
                    .put(JSONObject().put("label", "Νη").put("frequencyHz", 196.0))
                    .put(JSONObject().put("label", "Πα").put("frequencyHz", 220.0)),
            )
            .put("index", index)
            .put("baseIndex", 1)
            .put("timbre", "SOFT")
            .put("texts", JSONObject().put("title", "Ison · %1\$s").put("playing", "Holds %1\$s"))

    @Test
    fun readsThePagesRequestAndFillsMissingWordsInGreek() {
        val call = BackgroundIsonJson.read(page())!!
        assertEquals("Πα", call.request.held.label)
        assertEquals(220.0, call.request.held.frequencyHz, 0.0)
        assertEquals("SOFT", call.timbre)
        assertEquals("Ison · Α΄", call.texts.format(call.texts.title, call.request.modeName))
        assertEquals("Holds Πα", call.texts.format(call.texts.playing, "Πα"))
        assertEquals(IsonTexts.GREEK.stop, call.texts.stop)
    }

    @Test
    fun refusesARequestThatIsNotOne() {
        assertNull(BackgroundIsonJson.read(page(index = 2)))
        assertNull(BackgroundIsonJson.read(page().put("modeKey", "")))
        assertNull(BackgroundIsonJson.read(page().put("choices", JSONArray())))
        val badPitch = page()
        badPitch.getJSONArray("choices").getJSONObject(0).put("frequencyHz", -1)
        assertNull(BackgroundIsonJson.read(badPitch))
    }

    @Test
    fun writesBackWhatItRead() {
        val call = BackgroundIsonJson.read(page())!!
        assertEquals(call, BackgroundIsonJson.read(BackgroundIsonJson.write(call)))
    }
}
