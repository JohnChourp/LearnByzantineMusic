package com.johnchourp.learnbyzantinemusic.fixtures

import com.johnchourp.learnbyzantinemusic.R
import com.johnchourp.learnbyzantinemusic.modes.EightModesNavigation
import com.johnchourp.learnbyzantinemusic.modes.TheorySearch
import com.johnchourp.learnbyzantinemusic.modes.TheoryTopicCatalog
import com.johnchourp.learnbyzantinemusic.modes.TheoryTopicFavorites
import com.johnchourp.learnbyzantinemusic.modes.TheoryTopicLinks
import com.johnchourp.learnbyzantinemusic.notes.NoteEntity
import com.johnchourp.learnbyzantinemusic.notes.NotesSearch
import com.johnchourp.learnbyzantinemusic.search.SearchNormalizer
import java.io.File

/**
 * The theory search's golden fixtures (ClickUp `1amndjntq97`, PR 3). The texts are the app's own theory
 * strings in both languages (as Android hands them over: escapes and entities decoded), plus edge
 * cases; the queries are words cut from those texts in several spellings.
 */
internal object SearchFixtures {
    /** Text whose searchable form is easy to get wrong: case, accents, sigma, marks, odd code points. */
    private val EDGE_TEXTS = listOf(
        "", " ", "   πεταστή  ", " Έλξη ", "ΤΡΟΧΟΣ", "ΣΑΣ ΣΑΣ.", "Σ", "ΌΣΟΣ, ΤΌΣΟΣ!", "ὍΣΟΣ'Σ",
        "ΐΰΪΫϊϋ", "ᾼᾳῼ ᾅ ῗ", "é̂x", "́αρχή", "ΩΩÅÅ", "ﬁﬂ ß ẞ", "İstanbul ı I",
        "50% _ \\ % ", "Κύριε ἐκέκραξα", "ήχος ἦχος ΗΧΟΣ ηχοσ", "a🎵b", "Ǆ ǅ ǆ",
        "ΑΣ́", "ΑΣ‍Β", "Μ·Σ", "Ω ϴ ϑ ϐ ϕ ϰ ϱ ϵ", "ΟΣ̓", "ἈΣ1",
    )

    private val FIXED_QUERIES = listOf(
        "", "   ", "πεταστη", "πεταστή", "ΕΛΞΗ", "ελξη", "τροχοσ", "τροχος", "Τροχός", "σας", "σασ", "σ",
        "ηχος", "ΗΧΟΣ", "ήχος", "κυριε", "εκεκραξα", "e", "ex", "ω", "å", "fi", "ß", "ss", "i", "ı", "%",
        "_", "\\", "50%", "αρχη", "ΐ", "ι", "υ", "α", "ασ", "μ", "́", "b", "ab", "🎵",
        "οκταχορδον", "διαπασων", "octave", "diapason", "testimonies", " τροχός ", "σχημα xvi", "ιχ", "x",
    )

    /** Latin, Greek, combining marks and letterlike symbols: listed one by one, so a mismatch names the character. */
    private val READABLE_BLOCKS = listOf(0x0000..0x052F, 0x1E00..0x1FFF, 0x2100..0x214F, 0xFB00..0xFB06)

    /** BMP code points this JVM's Unicode does not define, as inclusive [first, last] ranges. */
    private fun undefinedRanges(): List<List<Int>> {
        val ranges = mutableListOf<MutableList<Int>>()
        (0..0xFFFF).filterNot { Character.isDefined(it) }.forEach { code ->
            val last = ranges.lastOrNull()
            if (last != null && last[1] == code - 1) last[1] = code else ranges += mutableListOf(code, code)
        }
        return ranges
    }

    private fun sha256(text: String): String =
        java.security.MessageDigest.getInstance("SHA-256").digest(text.toByteArray(Charsets.UTF_8))
            .joinToString("") { "%02x".format(it) }

    fun normalizer(): Map<String, Any> = linkedMapOf(
        "unicode" to "the JVM's own Unicode version; characters it does not define yet are left out, since a newer one may normalise them",
        "undefined" to undefinedRanges(),
        "bmp" to "every defined UTF-16 unit 0000 … FFFF but the surrogates, normalised alone, joined by U+0000, as UTF-8",
        "bmpSha256" to sha256((0..0xFFFF).filter { Character.isDefined(it) && it !in 0xD800..0xDFFF }.joinToString("\u0000") {
            SearchNormalizer.normalizeUntrimmed(it.toChar().toString())
        }),
        "changed" to READABLE_BLOCKS.flatMap { block -> block.mapNotNull { code ->
            val text = code.toChar().toString()
            SearchNormalizer.normalizeUntrimmed(text).takeIf { it != text }?.let { listOf(code, it) }
        } },
        "texts" to corpus().map { text -> // the untrimmed form only where it differs
            val untrimmed = SearchNormalizer.normalizeUntrimmed(text)
            val trimmed = SearchNormalizer.normalize(text)
            listOf(text, trimmed, untrimmed.takeIf { it != trimmed })
        },
    )

    fun theorySearch(): Map<String, Any> {
        val texts = matchTexts()
        val queries = queries(texts)
        return linkedMapOf(
            "texts" to texts,
            "queries" to queries,
            "matches" to texts.indices.map { t ->
                queries.indices.joinToString("") { q -> if (TheorySearch.matches(texts[t], queries[q])) "1" else "0" }
            },
            "ranges" to texts.indices.flatMap { t ->
                queries.indices.mapNotNull { q ->
                    TheorySearch.matchRanges(texts[t], queries[q])
                        .takeIf { it.isNotEmpty() }
                        ?.let { ranges -> listOf(t, q, ranges.map { listOf(it.first, it.last) }) }
                }
            },
        )
    }

    fun notes(): Map<String, Any> {
        val texts = matchTexts()
        val notes = texts.mapIndexed { i, text ->
            NoteEntity("n$i", texts[(i + 7) % texts.size], text, createdAtEpochMs = i.toLong(), updatedAtEpochMs = i.toLong())
        } + listOf(
            NoteEntity("seam", "Εσπερινός", "Κύριε", createdAtEpochMs = 0L, updatedAtEpochMs = 0L),
            NoteEntity("blank", "", "", createdAtEpochMs = 0L, updatedAtEpochMs = 0L),
        )
        val indexed = NotesSearch.index(notes)
        return linkedMapOf(
            "notes" to notes.map { listOf(it.id, it.title, it.body) },
            "indexed" to indexed.map { listOf(it.note.id, it.title, it.body) },
            "results" to (queries(texts) + listOf("εσπερινος κυριε", "οςκυ")).map { query ->
                listOf(query, NotesSearch.filter(indexed, query).map { it.id })
            },
        )
    }

    fun navigation(): Map<String, Any> {
        val keys = TheoryTopicCatalog.topics.map { it.key }
        val alphabet = listOf(keys[0], keys[5], keys[2], "unknown", EightModesNavigation.HOME_ENTRY_KEY)
        val paths = listOf(emptyList<String>()) + alphabet.map { listOf(it) } +
            alphabet.flatMap { a -> alphabet.map { b -> listOf(a, b) } }
        val targets = keys + listOf("unknown", EightModesNavigation.HOME_ENTRY_KEY)
        val subsets = (0 until (1 shl keys.size)).map { mask -> keys.filterIndexed { i, _ -> mask and (1 shl i) != 0 }.toSet() }
        return linkedMapOf(
            "homeEntryKey" to EightModesNavigation.HOME_ENTRY_KEY,
            "topics" to TheoryTopicCatalog.topics.map { listOf(it.key, it.bodyRes != 0) },
            "byKey" to (targets + listOf("")).map { listOf(it, TheoryTopicCatalog.byKey(it).key) },
            "entryKeys" to EightModesNavigation.navigationEntryKeys(),
            "paths" to paths.flatMap { path ->
                targets.map { target ->
                    listOf(
                        path,
                        target,
                        EightModesNavigation.resolveTopicPath(path, target),
                        EightModesNavigation.pathForLinkedTopic(path, target).toList(),
                        EightModesNavigation.pathForMenuTopic(target).toList(),
                    )
                }
            },
            "favoritesOrder" to (subsets + listOf(setOf("unknown"), setOf(keys[3], "unknown"))).map { favorites ->
                listOf(favorites.toList(), TheoryTopicFavorites.order(keys, favorites))
            },
            "filterEntries" to queries(matchTexts()).map { query ->
                val entries = matchTexts().mapIndexed { i, text ->
                    EightModesNavigation.NavigationEntry(key = "e$i", title = "t$i", searchableText = text)
                }
                listOf(query, EightModesNavigation.filterEntries(entries, query).map { it.key })
            },
        )
    }

    /**
     * The real menu rows, from each language's strings, for several sets of stars: [EightModesNavigation.buildEntries]
     * is what `entries(context)` calls. Each topic's title and body (null for a page with no body) go with them.
     */
    fun menuEntries(): Map<String, Any> {
        val keys = TheoryTopicCatalog.topics.map { it.key }
        val starSets = listOf(emptySet(), setOf(keys[5]), setOf(keys[6], keys[0]), keys.toSet())
        val homeParts = listOf(
            R.string.eight_modes_navigation_home_title,
            R.string.eight_modes_page_title,
            R.string.eight_modes_page_subtitle,
            R.string.eight_modes_current_mode_title,
        )
        val names = R.string::class.java.fields.associate { it.getInt(null) to it.name }
        return linkedMapOf(
            "languages" to listOf("values", "values-en").map { folder ->
                val strings = strings(folder)
                val text = { id: Int -> strings[names.getValue(id)] ?: error("${names[id]} missing in $folder") }
                linkedMapOf(
                    "folder" to folder,
                    "homeTitle" to text(R.string.eight_modes_navigation_home_menu_title),
                    "homeSearchParts" to homeParts.map(text),
                    "topics" to TheoryTopicCatalog.topics.map { topic ->
                        listOf(topic.key, text(topic.titleRes), if (topic.bodyRes == 0) null else text(topic.bodyRes))
                    },
                    "entries" to starSets.map { stars ->
                        listOf(
                            keys.filter { it in stars },
                            EightModesNavigation.buildEntries(text(R.string.eight_modes_navigation_home_menu_title), homeParts.map(text), stars, text)
                                .map { listOf(it.key, it.title, it.searchableText, it.topicKey) },
                        )
                    },
                )
            },
        )
    }

    /** Every text with no page excluded, then with each page it links to excluded in turn. */
    fun links(): Map<String, Any> {
        val texts = corpus() + LINK_EDGE_TEXTS
        return linkedMapOf(
            "cases" to texts.flatMap { text ->
                val plain = TheoryTopicLinks.findTopicLinks(text)
                val excluded = listOf(null) + plain.map { it.topicKey }.distinct()
                excluded.map { key ->
                    listOf(text, key, TheoryTopicLinks.findTopicLinks(text, key).map { listOf(it.start, it.endExclusive, it.topicKey) })
                }
            },
        )
    }

    private val LINK_EDGE_TEXTS = listOf(
        "(2)(6)(4)(9)(44)", "(44) (4) (444)", "( 2 )", "Σχήμα XVI και σχήμα  xvi και ΣΧΉΜΑ\tXVI", "Σχήμα XVI",
        "Figure XVI, figure\nxvi", "Οκτάχορδον ή διαπασών", "ΟΚΤΆΧΟΡΔΑ ή  ΔΙΑΠΑΣΏΝ", "οκτάχορδον ή διαπασών",
        "διαπασών(2)", "πεντάχορδον ή τον τροχόν", "πεντάχορδα ή τροχοί", "ΠΕΝΤΆΧΟΡΔΟΝ ή ΤΟΝ ΤΡΟΧΌΝ",
        "octave or diapason", "OCTAVES or Diapason", "pentachords or trochos", "pentachordal", "octave or diapason",
        "Οκτάχορδον́", "πεντάχορδάον", "(6) Οκτάχορδον ή διαπασών (6)",
        // Java's case-insensitive match compares upper and lower case, so it also takes İ and ı for i.
        "FİGURE XVI", "fıgure xvı", "dİapason", "PENTACHORD or TROCHOS", "pentachord or trochoſ",
        "οκτ\u1f71χορδον", "ΔΙΑΠΑΣΩΝ", "διαπασών µ \u0345", "\u03a3\u03c7\u03ae\u03bc\u03b1 XVI",
    )

    /** The app's theory strings in both languages, then the edge texts. */
    private fun corpus(): List<String> {
        val names = Regex("""^(theory_topic_|mode_theory_summary_|mode_theory_modulations_|eight_modes_)""")
        val strings = listOf("values", "values-en").flatMap { folder ->
            strings(folder).filterKeys { names.containsMatchIn(it) }.values
        }
        return (strings + EDGE_TEXTS).distinct()
    }

    /** The theory-related strings of a resource folder, by name, decoded as Android hands them over. */
    private fun strings(folder: String): Map<String, String> {
        val names = Regex("""^(theory_topic_|mode_theory_summary_|mode_theory_modulations_|eight_modes_)""")
        return Regex("""<string name="([^"]+)"[^>]*>(.*?)</string>""", RegexOption.DOT_MATCHES_ALL)
            .findAll(resource(folder))
            .filter { names.containsMatchIn(it.groupValues[1]) }
            .associate { it.groupValues[1] to androidText(it.groupValues[1], it.groupValues[2]) }
    }

    /** The texts searched against every query: the theory pages' titles and bodies, then the edge texts. */
    private fun matchTexts(): List<String> =
        corpus().filter { it.length in 1..2_000 }.let { all ->
            (all.filter { it.length > 40 }.take(24) + all.filter { it.length <= 40 }.take(16) + EDGE_TEXTS).distinct()
        }

    private fun queries(texts: List<String>): List<String> {
        val words = texts.filter { it.length > 40 }.take(8).flatMap { text ->
            val split = text.split(' ').filter { it.length >= 4 }
            listOf(0, 3, 7).mapNotNull { split.getOrNull(it) }
        }
        val variants = words.flatMap { word ->
            listOf(word, word.uppercase(), SearchNormalizer.normalize(word), word.take(3), word.drop(1))
        }
        return (FIXED_QUERIES + variants).distinct()
    }

    private fun resource(folder: String): String =
        listOf(File("app/src/main/res/$folder/strings.xml"), File("src/main/res/$folder/strings.xml"))
            .firstOrNull { it.exists() }
            ?.readText()
            ?: error("$folder/strings.xml not found from ${File("").absolutePath}")

    /** The text Android hands the app: the escapes and entities the theory strings use, decoded. */
    private fun androidText(name: String, raw: String): String {
        val decoded = raw
            .replace("\\'", "'").replace("\\\"", "\"").replace("\\n", "\n")
            .replace("&lt;", "<").replace("&gt;", ">").replace("&quot;", "\"").replace("&apos;", "'")
            .replace("&amp;", "&")
        require(!decoded.contains('\\') && !Regex("""&\w+;""").containsMatchIn(decoded) && !raw.contains("<")) {
            "$name uses an escape or markup the exporter does not decode: $raw"
        }
        return decoded
    }
}
