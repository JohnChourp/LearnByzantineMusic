package com.johnchourp.learnbyzantinemusic.modes

import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class TheoryTopicCatalogTest {
    @Test
    fun catalogContainsRequestedTheoryTopics() {
        // The keys are what a star is kept under: a page may change its title and its text, never its key.
        assertEquals(
            listOf("octave_diapason", "middle_acute_grave_diapason", "scale", "testimonies", "pentachord_trochos"),
            TheoryTopicCatalog.topics.map { it.key },
        )
    }

    @Test
    fun everyTopicHasATitleAndABody() {
        // Until 2026-12-23 four of the pages were a title and nothing else.
        TheoryTopicCatalog.topics.forEach { topic ->
            assertNotEquals(topic.key, 0, topic.titleRes)
            assertNotEquals(topic.key, 0, topic.bodyRes)
        }
    }

    @Test
    fun aTitleInQuotesOpensItsPage() {
        val quoted = listOf(TheoryTopicCatalog.SCALE, TheoryTopicCatalog.MIDDLE_ACUTE_GRAVE_DIAPASON, TheoryTopicCatalog.TESTIMONIES)
        listOf("values" to ("«" to "»"), "values-en" to ("“" to "”")).forEach { (folder, marks) ->
            quoted.forEach { key ->
                val title = marks.first + text(folder, "theory_topic_${key}_title") + marks.second
                assertEquals("$folder $title", listOf(key), TheoryTopicLinks.findTopicLinks(title).map { it.topicKey })
            }
        }
    }

    @Test
    fun everyPageIsLinkedFromAnotherOneInBothLanguages() {
        val keys = TheoryTopicCatalog.topics.map { it.key }
        listOf("values", "values-en").forEach { folder ->
            val linked = keys.flatMap { key ->
                TheoryTopicLinks.findTopicLinks(text(folder, "theory_topic_${key}_body"), excludedTopicKey = key).map { it.topicKey }
            }
            assertEquals(folder, keys.toSet(), linked.toSet())
        }
    }

    /** The numbers of the pages, as the 1881 Committee gives them, against the diatonic scale the app plays. */
    @Test
    fun theDiatonicTonesOfThePagesAreTheOnesTheAppPlays() {
        val names = listOf("Νη", "Πα", "Βου", "Γα", "Δι", "Κε", "Ζω", "Νη΄")
        val tones = listOf(6, 5, 4, 6, 6, 5, 4).map { 2 * it } // § 5–6 and the diagram, pp. 32–33.
        val scale = text("values", "theory_topic_scale_body").split("\\n")
        names.zipWithNext().zip(tones).forEach { (pair, moria) ->
            assertTrue("${pair.first}–${pair.second}: $moria", "${pair.first}–${pair.second}: $moria" in scale)
        }
        val fromPa = EightModeScaleDefinitions.DIATONIC.intervals
        assertEquals(tones, fromPa.takeLast(1) + fromPa.dropLast(1))
        val pentachord = tones.subList(1, 5)
        assertTrue(text("values", "theory_topic_pentachord_trochos_body").contains("${pentachord.take(3).joinToString(", ")} και ${pentachord[3]} μόρια"))
    }

    @Test
    fun theEnglishPagesHaveTheGreekPhthongiAndNumbersInTheSameOrder() {
        val greek = Regex("(?<!\\p{L})(?:Νη|Πα|Βου|Γα|Δι|Κε|Ζω)(?!\\p{L})|\\d+|\\n")
        val english = Regex("\\b(?:Ni|Pa|Vou|Ga|Di|Ke|Zo)\\b|\\d+|\\n")
        val names = mapOf("Νη" to "Ni", "Πα" to "Pa", "Βου" to "Vou", "Γα" to "Ga", "Δι" to "Di", "Κε" to "Ke", "Ζω" to "Zo")
        TheoryTopicCatalog.topics.forEach { topic ->
            val (inGreek, inEnglish) = listOf("values", "values-en").map { text(it, "theory_topic_${topic.key}_body").replace("\\n", "\n") }
            assertEquals(
                topic.key,
                greek.findAll(inGreek).map { names[it.value] ?: it.value }.toList(),
                english.findAll(inEnglish).map { it.value }.toList(),
            )
        }
    }

    private fun text(folder: String, name: String): String {
        val file = listOf(File("src/main/res/$folder/strings.xml"), File("app/src/main/res/$folder/strings.xml")).first { it.exists() }
        return Regex("""<string name="$name">(.*?)</string>""").find(file.readText())?.groupValues?.get(1)
            ?: error("$folder has no $name")
    }

    @Test
    fun linkPatternsPointOnlyToKnownTopics() {
        val topicKeys = TheoryTopicCatalog.topics.map { it.key }.toSet()
        TheoryTopicLinks.linkPatterns.forEach { pattern ->
            assertTrue(pattern.topicKey in topicKeys)
        }
    }

    @Test
    fun navigationMenuIncludesHomeAndEveryTheoryTopic() {
        assertEquals(
            listOf(EightModesNavigation.HOME_ENTRY_KEY) + TheoryTopicCatalog.topics.map { it.key },
            EightModesNavigation.navigationEntryKeys()
        )
    }

    @Test
    fun navigationPathsTrackInlineDepthButMenuJumpsDirectly() {
        val octachordPath = EightModesNavigation.pathForLinkedTopic(
            currentPathTopicKeys = emptyList(),
            targetTopicKey = TheoryTopicCatalog.OCTAVE_DIAPASON
        )
        assertEquals(listOf(TheoryTopicCatalog.OCTAVE_DIAPASON), octachordPath)

        val scalePath = EightModesNavigation.pathForLinkedTopic(
            currentPathTopicKeys = octachordPath,
            targetTopicKey = TheoryTopicCatalog.SCALE
        )
        assertEquals(
            listOf(TheoryTopicCatalog.OCTAVE_DIAPASON, TheoryTopicCatalog.SCALE),
            scalePath
        )

        assertEquals(
            listOf(TheoryTopicCatalog.PENTACHORD_TROCHOS),
            EightModesNavigation.pathForMenuTopic(TheoryTopicCatalog.PENTACHORD_TROCHOS)
        )
    }

    @Test
    fun topicPathResolutionAppendsCurrentTopicWhenMissing() {
        assertEquals(
            listOf(TheoryTopicCatalog.OCTAVE_DIAPASON, TheoryTopicCatalog.TESTIMONIES),
            EightModesNavigation.resolveTopicPath(
                pathTopicKeys = listOf(TheoryTopicCatalog.OCTAVE_DIAPASON),
                currentTopicKey = TheoryTopicCatalog.TESTIMONIES
            )
        )
    }

    @Test
    fun linkPatternsMatchRequestedReferencesAndSystemWords() {
        assertTrue(hasTopicLink("Οκτάχορδον ή διαπασών", TheoryTopicCatalog.OCTAVE_DIAPASON))
        assertTrue(hasTopicLink("πεντάχορδον ή τον τροχόν", TheoryTopicCatalog.PENTACHORD_TROCHOS))
    }

    @Test
    fun currentTopicLinksDoNotPointBackToTheSamePage() {
        val topicKeys = TheoryTopicLinks.findTopicLinks(
            textValue = "Η διαπασών και το πεντάχορδο ή τροχός. Δες «Κλίμακα» και «Υπάτη, Μέση, Νήτη».",
            excludedTopicKey = TheoryTopicCatalog.OCTAVE_DIAPASON
        ).map { it.topicKey }

        assertEquals(
            setOf(TheoryTopicCatalog.PENTACHORD_TROCHOS, TheoryTopicCatalog.SCALE, TheoryTopicCatalog.MIDDLE_ACUTE_GRAVE_DIAPASON),
            topicKeys.toSet(),
        )
    }

    @Test
    fun aNumberInBracketsOpensNothing() {
        // Until 2026-12-23 such numbers in the texts were links.
        assertEquals(emptyList<String>(), TheoryTopicLinks.findTopicLinks("(2) (4) (6) (9) (44) Σχήμα XVI").map { it.topicKey })
    }

    private fun hasTopicLink(textValue: String, topicKey: String): Boolean =
        TheoryTopicLinks.linkPatterns.any { pattern ->
            pattern.topicKey == topicKey && pattern.regex.containsMatchIn(textValue)
        }

    /**
     * ClickUp `869f4tph0` (A3): *«κάθε νέα σελίδα να είναι υποχρεωτικά searchable»*.
     *
     * A page becomes searchable by being in this catalog — `EightModesNavigation.entries()` builds
     * every row from it, and the menu is generated, never hand-written. So the thing to guard is
     * that nobody adds a page *around* the catalog, and that every catalog entry carries the text
     * the search actually indexes.
     */
    @Test
    fun everyCatalogTopicCanBeFoundByTheSearch() {
        val topics = TheoryTopicCatalog.topics
        assertTrue("the catalog must not be empty", topics.isNotEmpty())

        topics.forEach { topic ->
            // Titles are what the search indexes first; a topic without one could never be found.
            assertNotEquals("topic ${topic.key} has no title resource", 0, topic.titleRes)
            // Keys are stable identifiers, which is what makes a search hit addressable.
            assertTrue(
                "topic key '${topic.key}' must be an identifier",
                Regex("^[a-z0-9_]+$").matches(topic.key),
            )
            assertEquals(
                "byKey must round-trip ${topic.key}, otherwise a search result cannot open it",
                topic,
                TheoryTopicCatalog.byKey(topic.key),
            )
        }
    }

    @Test
    fun theGeneratedMenuCoversTheWholeCatalogAndNothingElse() {
        // navigationEntryKeys is the home entry plus every topic. If a page were ever added straight
        // to the menu instead of to the catalog, these two would stop agreeing.
        val expected = listOf(EightModesNavigation.HOME_ENTRY_KEY) + TheoryTopicCatalog.topics.map { it.key }
        assertEquals(expected, EightModesNavigation.navigationEntryKeys())
    }

    @Test
    fun searchableTextIsMatchedByTheSameRuleTheMenuUses() {
        // The rows the menu filters are NavigationEntry values; filtering them must go through
        // TheorySearch, so a title typed without accents finds its page.
        val rows = TheoryTopicCatalog.topics.map { topic ->
            EightModesNavigation.NavigationEntry(
                key = topic.key,
                title = topic.key,
                searchableText = "πεταστή ${topic.key}",
                topicKey = topic.key,
            )
        }
        assertEquals(
            "an unaccented query must still find every row",
            rows.size,
            EightModesNavigation.filterEntries(rows, "πεταστη").size,
        )
        assertEquals(
            "a blank query keeps every row",
            rows.size,
            EightModesNavigation.filterEntries(rows, "").size,
        )
        assertTrue(
            "an absent term finds nothing",
            EightModesNavigation.filterEntries(rows, "δενυπαρχει").isEmpty(),
        )
    }
}
