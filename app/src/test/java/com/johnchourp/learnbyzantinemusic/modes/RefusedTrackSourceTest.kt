package com.johnchourp.learnbyzantinemusic.modes

import com.johnchourp.learnbyzantinemusic.docs.KotlinSource
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/**
 * Keeps the handling of an `AudioTrack` that Android refuses (ClickUp `1amndjnw8qx`) under the local
 * gate. What it does is tested by `PhthongTonePlayerNoTrackTest`, which needs a device, so here the
 * source is read instead.
 */
class RefusedTrackSourceTest {

    private fun code(name: String): String {
        val file = File(KotlinSource.mainRoot, "com/johnchourp/learnbyzantinemusic/modes/$name")
        assertTrue("$file is missing", file.isFile)
        return KotlinSource.withoutComments(file.readText())
    }

    @Test
    fun theOnlyTrackIsBuiltWhereARefusalIsCaught() {
        val player = code("PhthongTonePlayer.kt")
        val guarded = Regex(
            """try\s*\{\s*builder\.build\(\)\s*\}\s*catch\s*\(\s*\w+\s*:\s*UnsupportedOperationException\s*\)""",
        )
        assertTrue("a refused track would close the app", guarded.containsMatchIn(player))
        assertTrue("one track builder", Regex("""AudioTrack\.Builder\(""").findAll(player).count() == 1)
    }

    @Test
    fun aSilentBackgroundIsonIsHandedBack() {
        val refusal = Regex("""if\s*\(\s*!sounding\s*\)\s*\{\s*refusals\.tryEmit\(request\)\s*finish\(\)\s*return\s*\}""")
        assertTrue("the notification would say «playing»", refusal.containsMatchIn(code("IsonPlaybackService.kt")))
    }
}
