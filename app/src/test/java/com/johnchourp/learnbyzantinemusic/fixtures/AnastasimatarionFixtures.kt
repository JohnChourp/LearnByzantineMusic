package com.johnchourp.learnbyzantinemusic.fixtures

import com.johnchourp.learnbyzantinemusic.R
import com.johnchourp.learnbyzantinemusic.anastasimatarion.AnastasimatarionCatalogLoader
import com.johnchourp.learnbyzantinemusic.anastasimatarion.AnastasimatarionCatalogParser
import com.johnchourp.learnbyzantinemusic.anastasimatarion.AnastasimatarionLabels
import com.johnchourp.learnbyzantinemusic.anastasimatarion.AnastasimatarionWeekMode
import com.johnchourp.learnbyzantinemusic.anastasimatarion.Hymn
import com.johnchourp.learnbyzantinemusic.anastasimatarion.HymnCatalog
import com.johnchourp.learnbyzantinemusic.anastasimatarion.HymnFolders
import java.io.File
import java.time.LocalDate
import java.time.LocalTime

/**
 * The Anastasimatarion's fixtures (ClickUp `1amndjntq9d`, PR 3):
 * - the shipped catalog as the app parses it, with each label's string name, each hymn's note label and folder,
 *   and what `find` answers for every two-digit code;
 * - the parser on small documents, where the JVM's and Android's `org.json` agree;
 * - the mode the page opens on and its badge at four times of every day of [FIRST_YEAR] … [LAST_YEAR];
 * - the opening-mode choice, the «Δείχνει» rule and the hymn-folder rules on generated inputs.
 *
 * String resources are written by name, the keys the Ionic app translates with.
 */
internal object AnastasimatarionFixtures {
    private const val FIRST_YEAR = 2020
    private const val LAST_YEAR = 2035

    private val stringNames: Map<Int, String> by lazy {
        R.string::class.java.fields.associate { it.getInt(null) to it.name }
    }

    private fun name(res: Int?): String? = res?.let { stringNames.getValue(it) }

    fun catalog(): Map<String, Any> {
        val catalog = AnastasimatarionCatalogParser.parse(assetText())
        return linkedMapOf(
            "root" to HymnFolders.ROOT,
            "modeOrder" to AnastasimatarionLabels.MODE_ORDER,
            "modes" to catalog.modes.map { mode ->
                linkedMapOf(
                    "key" to mode.key,
                    "name" to name(AnastasimatarionLabels.modeName(mode.key)),
                    "folder" to HymnFolders.modeFolder(mode.key),
                    "services" to mode.services.map { service ->
                        listOf(
                            service.key,
                            name(AnastasimatarionLabels.serviceName(service.key)),
                            service.groups.map { group ->
                                listOf(group.key, name(AnastasimatarionLabels.groupName(group.key)), group.hymns.map(::hymn))
                            },
                        )
                    },
                    "find" to (0..99).map { "%02d".format(it) }.mapNotNull { code ->
                        mode.find(code)?.let { listOf(code, it.serviceKey, it.groupKey, it.hymn.incipit) }
                    },
                )
            },
            "unknownLabels" to listOf("", "x", "First").map { key ->
                listOf(
                    key,
                    name(AnastasimatarionLabels.modeName(key)),
                    name(AnastasimatarionLabels.serviceName(key)),
                    name(AnastasimatarionLabels.groupName(key)),
                )
            },
            "notes" to NOTES.map { note -> noteLabel(note).let { listOf(note) + it } },
        )
    }

    /** code, incipit, note, the note's label (string name and argument), folder and folder prefix. */
    private fun hymn(hymn: Hymn): List<Any?> =
        listOf(hymn.code, hymn.incipit, hymn.note) + (hymn.note?.let(::noteLabel) ?: listOf(null, null)) +
            listOf(HymnFolders.hymnFolder(hymn), HymnFolders.hymnFolderPrefix(hymn))

    private fun noteLabel(note: String): List<String?> =
        AnastasimatarionLabels.note(note).let { listOf(name(it.res), it.argument) }

    fun parser(): Map<String, Any> = linkedMapOf(
        "cases" to PARSER_CASES.map { (name, raw) ->
            val parsed = runCatching { AnastasimatarionCatalogParser.parse(raw) }.getOrNull()
            linkedMapOf("name" to name, "raw" to raw, "result" to parsed?.let(::digest))
        },
    )

    private fun digest(catalog: HymnCatalog): List<Any> = catalog.modes.map { mode ->
        listOf(
            mode.key,
            mode.services.map { service ->
                listOf(service.key, service.groups.map { group -> listOf(group.key, group.hymns.map { listOf(it.code, it.incipit, it.note) }) })
            },
        )
    }

    /**
     * Per year, nine characters a day: the week's mode, then the opening mode and badge at 00:00, 11:59:59.999,
     * 12:00 and 23:59:59. A mode is its index in the cycle (0 … 7, `-` for none); a badge is `W` (week), `D` (Bright
     * Week day) or `V` (tonight's vespers), `-` with no mode.
     */
    fun weekModes(): Map<String, Any> {
        val times = listOf(LocalTime.MIDNIGHT, LocalTime.of(11, 59, 59, 999_000_000), LocalTime.NOON, LocalTime.of(23, 59, 59))
        val badges = mapOf(
            R.string.anastasimatarion_week_mode_template to "W",
            R.string.anastasimatarion_day_mode_template to "D",
            R.string.anastasimatarion_vespers_mode_template to "V",
        )
        val index = { key: String? -> key?.let { AnastasimatarionLabels.MODE_ORDER.indexOf(it).toString() } ?: "-" }
        return linkedMapOf(
            "times" to times.map { it.toSecondOfDay() + it.nano / 1e9 },
            "badges" to badges.map { (res, code) -> listOf(code, name(res)) },
            "years" to (FIRST_YEAR..LAST_YEAR).map { year ->
                val first = LocalDate.of(year, 1, 1)
                val codes = (0 until first.lengthOfYear()).joinToString("") { offset ->
                    val day = first.plusDays(offset.toLong())
                    index(AnastasimatarionWeekMode.weekModeKey(day)) + times.joinToString("") { time ->
                        val current = AnastasimatarionWeekMode.currentMode(day.atTime(time))
                        if (current == null) "--" else index(current.modeKey) + badges.getValue(current.badgeRes)
                    }
                }
                listOf(year, codes)
            },
        )
    }

    fun rules(): Map<String, Any> {
        val keys = listOf(null, "", "first", "plagal_fourth", "varys", "Varys", "ninth", " first")
        val currents = listOf(null) + AnastasimatarionLabels.MODE_ORDER.map {
            AnastasimatarionWeekMode.CurrentMode(it, R.string.anastasimatarion_week_mode_template)
        }
        val hymns = listOf(Hymn("02", "Τὰς ἑσπερινὰς ἡμῶν εὐχάς", null), Hymn("12", "x", null), Hymn("1", "y", null), Hymn("", "z", null))
        return linkedMapOf(
            "openingModeKey" to keys.flatMap { saved ->
                keys.map { requested -> listOf(saved, requested, AnastasimatarionWeekMode.openingModeKey(saved, requested)) }
            },
            "showsOtherMode" to AnastasimatarionLabels.MODE_ORDER.flatMap { selected ->
                currents.map { current -> listOf(selected, current?.modeKey, AnastasimatarionWeekMode.showsOtherMode(selected, current)) }
            },
            "sanitize" to SANITIZE_CASES.map { listOf(it, HymnFolders.sanitize(it)) },
            "isHymnFolder" to hymns.flatMap { hymn ->
                FOLDER_NAMES.map { folder -> listOf(hymn.code, folder, HymnFolders.isHymnFolder(folder, hymn)) }
            },
            "savingFolderOf" to hymns.take(2).flatMap { hymn ->
                FOLDER_LISTS.map { folders ->
                    listOf(hymn.code, hymn.incipit, folders, HymnFolders.savingFolderOf(hymn, folders) { it })
                }
            },
            "displaySegments" to listOf(null, "02 my own name").map { existing ->
                listOf(existing, HymnFolders.displaySegments("first", hymns.first(), existing))
            },
        )
    }

    private fun assetText(): String =
        listOf("app/src/main/assets", "src/main/assets")
            .map { File(it, AnastasimatarionCatalogLoader.ASSET_NAME) }
            .firstOrNull { it.isFile }
            ?.readText(Charsets.UTF_8)
            ?: error("${AnastasimatarionCatalogLoader.ASSET_NAME} not found from ${File("").absolutePath}")

    private val NOTES = listOf(
        "Θεοτοκίο", "Ψαλμός 140", "Ωδή α΄", "Ωδή  γ΄ ", "Ωδή ", "Ωδή", "θεοτοκίο", "Θεοτοκίο ", " Θεοτοκίο",
        "Δοξαστικό", "Ωδή\u00a0ζ΄", "Ωδή ς΄\u00a0",
    )

    private val PARSER_CASES = listOf(
        "one hymn" to """{"modes":[{"key":"m","services":[{"key":"s","groups":[{"key":"g","hymns":[{"code":"01","incipit":"X"}]}]}]}]}""",
        "no modes" to """{"modes":[]}""",
        "notes: absent, empty, blank, text with spaces" to
            """{"modes":[{"key":"m","services":[{"key":"s","groups":[{"key":"g","hymns":[""" +
            """{"code":"01","incipit":"A"},{"code":"02","incipit":"B","note":""},{"code":"03","incipit":"C","note":"   "},""" +
            """{"code":"04","incipit":"D","note":" Ωδή α΄ "}]}]}]}]}""",
        "notes: what Kotlin calls blank, and a mark it does not" to
            """{"modes":[{"key":"m","services":[{"key":"s","groups":[{"key":"g","hymns":[""" +
            """{"code":"01","incipit":"A","note":"\u001c"},{"code":"02","incipit":"B","note":"\u00a0"},""" +
            """{"code":"03","incipit":"C","note":"\ufeff"}]}]}]}]}""",
        "extra fields are ignored" to
            """{"version":1,"remark":"r","modes":[{"key":"m","extra":2,"services":[{"key":"s","groups":[{"key":"g","hymns":[""" +
            """{"code":"01","incipit":"X","other":true}]}]}]}]}""",
        "two modes, empty groups" to
            """{"modes":[{"key":"a","services":[]},{"key":"b","services":[{"key":"s","groups":[{"key":"g","hymns":[]}]}]}]}""",
        "no modes key" to """{"version":1}""",
        "modes is not a list" to """{"modes":{}}""",
        "a mode without key" to """{"modes":[{"services":[]}]}""",
        "a mode without services" to """{"modes":[{"key":"m"}]}""",
        "a group without hymns" to """{"modes":[{"key":"m","services":[{"key":"s","groups":[{"key":"g"}]}]}]}""",
        "a hymn without code" to """{"modes":[{"key":"m","services":[{"key":"s","groups":[{"key":"g","hymns":[{"incipit":"X"}]}]}]}]}""",
        "a hymn without incipit" to """{"modes":[{"key":"m","services":[{"key":"s","groups":[{"key":"g","hymns":[{"code":"01"}]}]}]}]}""",
        "not json" to "not json",
        "a list" to "[]",
    )

    private val SANITIZE_CASES: List<String> = buildList {
        (0..0x7f).forEach { add("a${it.toChar()}b") }
        (0x80..0x9f).forEach { add("a${it.toChar()}b") }
        listOf('\u00a0', '\u1680', '\u2000', '\u2007', '\u2028', '\u202f', '\u3000', '\ufeff', '\u001c').forEach { char ->
            add("${char}a${char}b${char}")
        }
        add("a/b\\c:d?e")
        add("  Ὦ   θαύματος.. ")
        add("x\"*<>|y")
        add("λ".repeat(200))
        add("α".repeat(59) + ".")
        add("α".repeat(58) + ". .x")
        add("α".repeat(60) + "β")
        add("α".repeat(59) + " β")
        add("...")
        add(" . ")
        add("")
        add("Ὅτι ἐκ τοῦ λάκκου\n\tτῆς ἀπωλείας")
        add("😀".repeat(31))
    }

    private val FOLDER_NAMES = listOf(
        null, "", "0", "02", "02 ", "02 Τὰς ἑσπερινὰς ἡμῶν εὐχάς", "02 my own name", "020 other", "02x", " 02 x",
        "12 Κυκλώσατε", "12", "02\tx", "1", "1 ", " ",
    )

    private val FOLDER_LISTS = listOf(
        emptyList(),
        listOf("01 Κύριε ἐκέκραξα", "02"),
        listOf("02", "02 Τὰς ἑσπερινὰς ἡμῶν εὐχάς"),
        listOf("020 other", "12"),
        listOf("02 my own name", "02 Τὰς ἑσπερινὰς ἡμῶν εὐχάς"),
        listOf("12 x", "12"),
    )
}
