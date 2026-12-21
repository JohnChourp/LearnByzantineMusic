package com.johnchourp.learnbyzantinemusic.modes

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.w3c.dom.Element
import java.io.File
import javax.xml.parsers.DocumentBuilderFactory

/**
 * The launcher shortcut «Ίσο» (ClickUp `869f5x2dq`).
 *
 * A static shortcut is resource XML that names a class and an extra by string, so nothing compiles
 * it against the code it opens: rename the activity or the extra and the shortcut quietly opens the
 * page without the ison — or not at all. This holds the XML to the code, and to what the shortcut is
 * for: it plays, it never records, and it is not a messaging shortcut.
 */
class IsonShortcutTest {

    private fun repoFile(path: String): File =
        listOf(File("app/$path"), File(path)).firstOrNull { it.exists() }
            ?: error("$path not found from ${File("").absolutePath}")

    private fun elements(parent: Element, tag: String): List<Element> {
        val nodes = parent.getElementsByTagName(tag)
        return (0 until nodes.length).map { nodes.item(it) as Element }
    }

    private fun root(path: String): Element =
        DocumentBuilderFactory.newInstance().newDocumentBuilder().parse(repoFile(path)).documentElement

    private val shortcuts: List<Element> by lazy { elements(root(MAIN_SHORTCUTS), "shortcut") }

    /** The debug build's own copy (ClickUp `1amndjnu1hg`): debug builds take it instead of the main file. */
    private val debugShortcuts: List<Element> by lazy { elements(root(DEBUG_SHORTCUTS), "shortcut") }

    private val ison: Element by lazy {
        shortcuts.singleOrNull { it.getAttribute("android:shortcutId") == "ison" }
            ?: error("no shortcut with id «ison» in ${shortcuts.map { it.getAttribute("android:shortcutId") }}")
    }

    private val isonIntent: Element by lazy { elements(ison, "intent").single() }

    /** The release `applicationId`, read from the one place it is written. */
    private val applicationId: String by lazy {
        Regex("""^\s*applicationId\s*=\s*"([^"]+)"""", RegexOption.MULTILINE)
            .find(repoFile("build.gradle.kts").readText())?.groupValues?.get(1)
            ?: error("no applicationId in build.gradle.kts")
    }

    /** The debug build's package: the release one plus the `applicationIdSuffix` of the `debug { }` block. */
    private val debugApplicationId: String by lazy {
        val debugBlock = Regex("""^\s*debug\s*\{(.*?)^\s*}""", setOf(RegexOption.MULTILINE, RegexOption.DOT_MATCHES_ALL))
            .find(repoFile("build.gradle.kts").readText())?.groupValues?.get(1)
            ?: error("no debug { } block in build.gradle.kts")
        val suffix = Regex("""^\s*applicationIdSuffix\s*=\s*"([^"]+)"""", RegexOption.MULTILINE)
            .find(debugBlock)?.groupValues?.get(1)
            ?: error("no applicationIdSuffix in the debug { } block of build.gradle.kts")
        applicationId + suffix
    }

    /** Every element of a shortcuts file, in order, as its depth, tag and attributes, without targetPackage. */
    private fun withoutPackage(path: String): List<String> {
        val document = root(path)
        return elements(document, "*").map { element ->
            val depth = generateSequence(element.parentNode) { it.parentNode }.takeWhile { it != document }.count()
            val attributes = (0 until element.attributes.length).map { element.attributes.item(it) }
                .filter { it.nodeName != "android:targetPackage" }
                .map { "${it.nodeName}=${it.nodeValue}" }
                .sorted()
            "$depth ${element.tagName} $attributes"
        }
    }

    @Test
    fun everyShortcutOpensTheReleasedPackage() {
        // targetPackage cannot follow the build: a @string there reaches the launcher unresolved
        // (measured: «cmp=@2131559719/…»), and res/xml has no manifest placeholders. So it is written
        // out, and held here to the applicationId, or a package rename leaves the shortcuts dead.
        val packages = shortcuts.flatMap { elements(it, "intent") }.map { it.getAttribute("android:targetPackage") }
        assertEquals(listOf(applicationId, applicationId), packages)
    }

    @Test
    fun theDebugBuildsShortcutsOpenTheDebugPackage() {
        // Without its own copy a debug install's shortcuts opened the released app (ClickUp 1amndjnu1hg).
        val packages = debugShortcuts.flatMap { elements(it, "intent") }.map { it.getAttribute("android:targetPackage") }
        assertEquals(listOf(debugApplicationId, debugApplicationId), packages)
    }

    @Test
    fun theDebugCopyDiffersFromTheMainFileOnlyInThePackage() {
        val main = withoutPackage(MAIN_SHORTCUTS)
        // Guards the comparison: an empty parse would make the two lists equal.
        assertTrue("no shortcuts parsed from $MAIN_SHORTCUTS", main.any { it.contains(" shortcut ") })
        assertEquals(main, withoutPackage(DEBUG_SHORTCUTS))
    }

    @Test
    fun bothShortcutsAreThereAndTheRecordingOneIsUntouched() {
        // Guards the slice: a parse that found nothing would let every assertion below pass.
        assertEquals(listOf("new_recording", "ison"), shortcuts.map { it.getAttribute("android:shortcutId") })
    }

    @Test
    fun itOpensTheEightModesPageAndNothingElse() {
        assertEquals("android.intent.action.VIEW", isonIntent.getAttribute("android:action"))
        assertEquals(
            "com.johnchourp.learnbyzantinemusic.modes.EightModesActivity",
            isonIntent.getAttribute("android:targetClass"),
        )
        // The class it names is real, and declared.
        assertTrue(repoFile("src/main/java/com/johnchourp/learnbyzantinemusic/modes/EightModesActivity.kt").isFile)
        assertTrue(repoFile("src/main/AndroidManifest.xml").readText().contains("android:name=\".modes.EightModesActivity\""))
    }

    @Test
    fun itAsksForTheIsonWithTheExtraTheActivityReads() {
        val extra = elements(isonIntent, "extra").singleOrNull()
        assertNotNull("the shortcut must carry the start-ison extra", extra)
        assertEquals(EightModesActivity.EXTRA_START_ISON, extra!!.getAttribute("android:name"))
        assertEquals("true", extra.getAttribute("android:value"))
    }

    @Test
    fun itIsNotAConversationShortcut() {
        val categories = elements(ison, "categories").map { it.getAttribute("android:name") }
        assertFalse("«Ίσο» is not a messaging shortcut: $categories", "android.shortcut.conversation" in categories)
    }

    @Test
    fun itsLabelsExistInBothLanguages() {
        listOf("android:shortcutShortLabel", "android:shortcutLongLabel").forEach { attribute ->
            val name = ison.getAttribute(attribute).removePrefix("@string/")
            listOf("src/main/res/values/strings.xml", "src/main/res/values-en/strings.xml").forEach { path ->
                assertTrue("$name missing from $path", repoFile(path).readText().contains("<string name=\"$name\">"))
            }
        }
    }

    private companion object {
        const val MAIN_SHORTCUTS = "src/main/res/xml/shortcuts.xml"
        const val DEBUG_SHORTCUTS = "src/debug/res/xml/shortcuts.xml"
    }
}
