package com.johnchourp.learnbyzantinemusic.modes

import com.johnchourp.learnbyzantinemusic.R
import com.johnchourp.learnbyzantinemusic.modes.ui.EIGHT_MODES
import com.johnchourp.learnbyzantinemusic.music.Mode
import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class ModeTheoryCatalogTest {
    @Test
    fun catalogCoversAllEightModesWithThreeStyleRows() {
        assertEquals(8, ModeTheoryCatalog.modes.size)

        ModeTheoryCatalog.modes.forEach { theory ->
            assertNotEquals(0, theory.titleRes)
            assertNotEquals(0, theory.apichimaRes)
            assertNotEquals(0, theory.modulationsRes)
            assertNotEquals(0, theory.attractionsRes)
            assertNotEquals(0, theory.phthoresRes)
            assertEquals(3, theory.styleRows.size)

            theory.styleRows.forEach { row ->
                assertNotEquals(0, row.styleNameRes)
                assertNotEquals(0, row.systemRes)
                assertNotEquals(0, row.scaleRes)
                assertNotEquals(0, row.dominantsRes)
                assertNotEquals(0, row.cadencesRes)
                assertNotEquals(0, row.finalCadencesRes)
            }
        }
    }

    @Test
    fun selectedModeTheoryScreenHasRequiredSectionAndTableLabels() {
        val requiredStringResources = listOf(
            R.string.mode_theory_section_apichima,
            R.string.mode_theory_section_syllables_phthongs,
            R.string.mode_theory_style_eirmologic,
            R.string.mode_theory_style_sticheraric,
            R.string.mode_theory_style_papadic,
            R.string.mode_theory_section_modulations,
            R.string.mode_theory_section_attractions,
            R.string.mode_theory_section_phthores,
            R.string.mode_theory_field_system,
            R.string.mode_theory_field_dominant_phthongs,
            R.string.mode_theory_field_cadences,
            R.string.mode_theory_field_final_cadences
        )

        requiredStringResources.forEach { resId ->
            assertNotEquals(0, resId)
        }
    }

    // ---- what the 1881 Committee writes (ClickUp `1amndjnwybd`) --------------------------------------

    /** Heirmologic, sticheraric, papadic: the dominants, the cadences, the final cadences, as the page shows them. */
    private val fromTheBook = mapOf(
        // § 58, p. 50; § 62, p. 51.
        Mode.FIRST to listOf(
            Triple("Πα, Δι", "Ατελείς: Δι\\nΕντελείς: Πα", "Πα"),
            Triple("Πα, Γα, ή Κε, Νη", "Ατελείς: Πα, Γα, Δι\\nΕντελείς: Πα (η βάση)", "Πα (η βάση)"),
            Triple("Πα, Γα, Δι, Κε", "Ατελείς: Πα, Γα, Δι, Κε\\nΕντελείς: Πα, Δι, Κε", "Πα (η βάση)"),
        ),
        // § 67 and § 70, p. 52.
        Mode.SECOND to listOf(
            Triple("Πα, Δι", "Ατελείς: Πα, Δι\\nΕντελείς: Πα", "Πα"),
            Triple("Βου, Δι· σπανίως: κάτω Νη, υψηλός Ζω", "Ατελείς: Βου, Δι· σπανίως: κάτω Νη, υψηλός Ζω\\nΕντελείς: δεν τις ορίζει η Επιτροπή του 1881", GAP),
            Triple("Βου, Δι· σπανίως: κάτω Νη, υψηλός Ζω", "Ατελείς: Βου, Δι· σπανίως: κάτω Νη, υψηλός Ζω\\nΕντελείς: δεν τις ορίζει η Επιτροπή του 1881", GAP),
        ),
        // § 75 and § 78, p. 53.
        Mode.THIRD to listOf(
            Triple("Γα, Κε", "Ατελείς: Γα, Κε\\nΕντελείς: Πα, Κε", "Γα"),
            Triple("Γα, Κε", "Ατελείς: Γα, Κε\\nΕντελείς: Πα, Κε", "Γα"),
            Triple(GAP, "Ατελείς: Γα, Κε\\nΕντελείς: Πα, Κε", "Γα"),
        ),
        // § 82, p. 54; § 85, p. 55.
        Mode.FOURTH to listOf(
            Triple("Βου, Δι", "Ατελείς: Πα, Βου, Δι\\nΕντελείς: Βου", "Βου"),
            Triple("Πα, Βου, Δι", "Ατελείς: Δι, Βου\\nΕντελείς: Πα", "Βου"),
            Triple("Βου, Δι, Ζω", "Ατελείς: Βου, Ζω\\nΕντελείς: Νη", "Δι"),
        ),
        // § 90, p. 56; § 93, pp. 56–57.
        Mode.PLAGAL_FIRST to listOf(
            Triple("Κε, Νη΄", "Ατελείς: Νη΄ (ως Γα), Κε (ως Πα)\\nΕντελείς: Κε (ως Πα)", "Κε (ως Πα)"),
            Triple("Πα, Δι, Κε", "Ατελείς: Δι, Κε\\nΕντελείς: Δι, Πα", "Πα"),
            Triple("Πα, Δι, Κε", "Ατελείς: Δι, Κε\\nΕντελείς: Δι, Πα", "Πα"),
        ),
        // § 98, p. 57; § 101, p. 58.
        Mode.PLAGAL_SECOND to listOf(
            Triple("Βου, Δι", "Ατελείς: Βου, Δι· σπανίως: Νη\\nΕντελείς: Βου", "Δι, Βου"),
            Triple("Πα, Δι, Κε", "Ατελείς: Δι, Κε, Πα\\nΕντελείς: Πα, Δι", "Πα, Δι"),
            Triple("Πα, Δι, Κε", "Ατελείς: Δι, Κε, Πα\\nΕντελείς: Πα, Δι", "Πα, Δι"),
        ),
        // § 106, p. 59; § 109, p. 60.
        Mode.VARYS to listOf(
            Triple("Γα, Δι, Ζω", "Ατελείς: Γα, Δι, Πα\\nΕντελείς: Γα", "Γα"),
            Triple("Γα, Δι, Ζω", "Ατελείς: Γα, Δι, Πα\\nΕντελείς: Γα", "Γα"),
            Triple("Ζω, Πα, Γα, Δι (διατονικός Βαρύς)", "Ατελείς: Ζω, Πα, Γα, Δι, οξύς Ζω\\nΕντελείς: Ζω", "Ζω"),
        ),
        // § 113 and § 116, p. 61.
        Mode.PLAGAL_FOURTH to listOf(
            Triple("Νη, Βου, Δι", "Ατελείς: Δι, Βου, βαρύς Νη, οξύς Νη\\nΕντελείς: Νη· σπανίως: βαρύς Δι, μέσος Δι", "Νη"),
            Triple("Νη, Βου, Δι", "Ατελείς: Δι, Βου, βαρύς Νη, οξύς Νη\\nΕντελείς: Νη· σπανίως: βαρύς Δι, μέσος Δι", "Νη"),
            Triple("Νη, Βου, Δι", "Ατελείς: Δι, Βου, βαρύς Νη, οξύς Νη\\nΕντελείς: Νη· σπανίως: βαρύς Δι, μέσος Δι", "Νη"),
        ),
    )

    @Test
    fun theDominantsAndTheCadencesAreTheCommittees() {
        assertEquals(Mode.entries.toSet(), fromTheBook.keys)
        fromTheBook.forEach { (mode, styles) ->
            val shown = ModeTheoryCatalog.byKey(mode.key).styleRows.map { row ->
                Triple(text("values", row.dominantsRes), text("values", row.cadencesRes), text("values", row.finalCadencesRes))
            }
            assertEquals(mode.key, styles, shown)
        }
    }

    @Test
    fun theEnglishNamesTheSamePhthongiInTheSameOrder() {
        val greek = Regex("(?<!\\p{L})(?:Νη|Πα|Βου|Γα|Δι|Κε|Ζω)(?!\\p{L})")
        val english = Regex("\\b(Ni|Pa|Vou|Ga|Di|Ke|Zo)\\b")
        val order = listOf("Νη" to "Ni", "Πα" to "Pa", "Βου" to "Vou", "Γα" to "Ga", "Δι" to "Di", "Κε" to "Ke", "Ζω" to "Zo").toMap()
        ModeTheoryCatalog.modes.flatMap { it.styleRows }
            .flatMap { listOf(it.systemRes, it.dominantsRes, it.cadencesRes, it.finalCadencesRes) }.distinct().forEach { id ->
                val inGreek = greek.findAll(text("values", id)).map { order.getValue(it.value) }.toList()
                val inEnglish = english.findAll(text("values-en", id)).map { it.value }.toList()
                assertEquals(nameOf(id), inGreek, inEnglish)
            }
    }

    /** The heirmologic, the sticheraric and the papadic. */
    private val systemsOfTheBook = Mode.entries.associateWith { mode ->
        when (mode) {
            // § 55, p. 49.
            Mode.FIRST -> List(3) { "Διαπασών· σε πολλά μέλη πεντάχορδο ή τροχός, με τον Κε ως Πα" }
            // § 80 and its note, p. 54.
            Mode.FOURTH -> List(3) {
                "Διαπασών· σε μερικά μέλη, κυρίως στιχηραρικά και παπαδικά, πεντάχορδο ή τροχός, " +
                    "με τον υψηλό Πα ως Δι"
            }
            // § 91, p. 56, with § 55.
            Mode.PLAGAL_FIRST -> listOf("Πεντάχορδο ή τροχός, με τον Κε ως Πα", "Διαπασών", "Διαπασών")
            // § 48–49, pp. 47–48.
            else -> List(3) { "Διαπασών" }
        }
    }

    @Test
    fun theSystemsAreTheCommittees() {
        systemsOfTheBook.forEach { (mode, inTheBook) ->
            assertEquals(mode.key, inTheBook, ModeTheoryCatalog.byKey(mode.key).styleRows.map { text("values", it.systemRes) })
        }
    }

    @Test
    fun everyScaleOfTheAppIsTheBooksDiapason() {
        // § 48–49, pp. 47–48: two similar tetrachords, 15 τμήματα each (§ 43, p. 46), with a major tone of 6 between them.
        EIGHT_MODES.forEach { row ->
            val twoOctaves = row.scale.repeatedIntervals(2)
            val starts = (0 until 7).filter { start ->
                val steps = twoOctaves.subList(start, start + 7)
                steps.take(3) == steps.takeLast(3) && steps.take(3).sum() == 2 * 15 && steps[3] == 2 * 6
            }
            assertTrue("${row.mode.key} ${row.scale.intervals}", starts.isNotEmpty())
        }
    }

    /** The changes of base, scale and ήχος that the book gives for each ήχος. */
    private val modulationsOfTheBook = mapOf(
        // § 55, p. 49.
        Mode.FIRST to "Σε πολλά μέλη η βάση γίνεται ο Κε, ως Πα, κατά το πεντάχορδο ή τον τροχό.",
        // § 64, pp. 51–52; the note of § 67 and § 70, p. 52.
        Mode.SECOND to "Ειρμολογικά:\nΤο μέλος είναι σε πλ. Β΄ ήχο.\n\n" +
            "Στιχηραρικά και παπαδικά:\nΑντί για τον Δι, η βάση είναι μερικές φορές ο Βου και πολύ σπάνια ο Νη.",
        // the note of § 72, p. 53.
        Mode.THIRD to "Παπαδικά:\nΟ Νη μπαίνει πάνω στον Γα, και το μέλος ακολουθεί την κλίμακα του πλ. Δ΄.",
        // the note of § 80, p. 54.
        Mode.FOURTH to "Σε μερικά μέλη, κυρίως στιχηραρικά και παπαδικά, εφαρμόζεται και το πεντάχορδο ή " +
            "τροχός. Τότε ο υψηλός Πα γίνεται Δι.",
        // § 88 and § 91, p. 56.
        Mode.PLAGAL_FIRST to "Έχει και δεύτερη κλίμακα από τον Πα: το πρώτο τετράχορδο διατονικό και το δεύτερο εναρμόνιο.\n\n" +
            "Ειρμολογικά:\nΗ βάση είναι ο Κε, και το μέλος προχωρεί όπως από τον Πα.",
        // § 95, the note of § 96, and § 98, p. 57.
        Mode.PLAGAL_SECOND to "Εκτός από τον Πα, έχει βάση και τον Δι. Αυτό οι μουσικοί το λένε νενανώ.\n\n" +
            "Ειρμολογικά:\nΤο μέλος είναι σε Β΄ ήχο, με βάση τον Δι.\n\n" +
            "Στιχηραρικά και παπαδικά:\nΧρησιμοποιούν και μικτή κλίμακα: το πρώτο τετράχορδο χρωματικό και το δεύτερο διατονικό, του Δ΄ ήχου.",
        // § 103, pp. 58–59; § 108, p. 60.
        Mode.VARYS to "Αργά στιχηραρικά:\nΧρησιμοποιούν μικτή κλίμακα. Η Επιτροπή του 1881 δεν την περιγράφει.\n\n" +
            "Παπαδικά:\nΤο μέλος είναι διατονικό, με βάση τον διατονικό Ζω.",
        // § 111, p. 60.
        Mode.PLAGAL_FOURTH to "Σε μερικά μέλη η βάση γίνεται ο Γα, με τα διαστήματα που έχει ο ήχος από τον Νη. Το " +
            "ίδιο και σε μερικά ειρμολογικά, αργά και σύντομα.",
    )

    @Test
    fun theModulationsAreTheCommittees() {
        assertEquals(Mode.entries.toSet(), modulationsOfTheBook.keys)
        modulationsOfTheBook.forEach { (mode, inTheBook) ->
            assertEquals(mode.key, inTheBook, shown("values", ModeTheoryCatalog.byKey(mode.key).modulationsRes))
        }
    }

    /**
     * The attractions in the book's τμήματα, a sharp up and a flat down. «Κε +1 και άλλα +2» is one τμήμα most of the
     * time and two more at Ζω; «Πα +1 ή +2» is one or two in all. The cards write them in μόρια, twice as many.
     */
    private val attractionsOfTheBook = mapOf(
        Mode.FIRST to "Ειρμολογικά: Βου +1, Γα +4, Ζω -3. Στιχηραρικά, ιδίως παπαδικά: Δι -2", // § 59–60, p. 50
        Mode.SECOND to "Γα +2", // § 68, p. 52
        Mode.THIRD to "Βου +1", // § 76, p. 53
        // § 83, pp. 54–55.
        Mode.FOURTH to "Ειρμολογικά: Πα +3, Γα -1, Ζω -1. Στιχηραρικά: Γα +1. Παπαδικά: Κε +1 και άλλα +2, Γα +4",
        Mode.PLAGAL_FIRST to "Ειρμολογικά: Ζω -3. Μέλη με βάση τον Πα: Ζω -3", // § 91, p. 56
        Mode.PLAGAL_SECOND to "Ειρμολογικά: Γα +1. Στιχηραρικά και παπαδικά: Γα +1", // § 99, p. 58
        // § 107, p. 59.
        Mode.VARYS to "Ειρμολογικά και στιχηραρικά: Κε +1, Κάτω Πα +1, Βου +1. " +
            "Παπαδικά (διατονικός Βαρύς): Γα +3, Κε +3, Βου -2",
        Mode.PLAGAL_FOURTH to "Πα +1 ή +2, Βου +1, Γα +2, Ζω +2", // § 114, p. 61
    )

    @Test
    fun theAttractionsAreTheCommitteesInMoria() {
        assertEquals(Mode.entries.toSet(), attractionsOfTheBook.keys)
        attractionsOfTheBook.forEach { (mode, inTheBook) ->
            assertEquals(mode.key, inTheBook, attractionsInTmimata(shown("values", ModeTheoryCatalog.byKey(mode.key).attractionsRes)))
        }
    }

    /** What the card says, in the form of [attractionsOfTheBook]; the lines that name no size are left out. */
    private fun attractionsInTmimata(card: String): String =
        card.split("\n\n").joinToString(". ") { style ->
            val lines = style.split("\n")
            val heading = lines.first().takeIf { it.endsWith(":") }
            val sizes = lines.filter { "μόρια" in it }.joinToString(", ") { line ->
                val sign = if ("δίεση" in line) "+" else "-"
                assertTrue(line, ("δίεση" in line) != ("ύφεση" in line))
                val moria = Regex("\\d+").findAll(line).map { it.value.toInt() }.toList()
                assertTrue(line, moria.isNotEmpty() && moria.all { it % 2 == 0 })
                val joined = if ("και άλλα" in line) " και άλλα " else " ή "
                line.substringBefore(":") + " " + moria.joinToString(joined) { "$sign${it / 2}" }
            }
            listOfNotNull(heading, sizes).joinToString(" ")
        }

    /** § 119, p. 62: the signs that are each ήχος's own, in the order of the card. */
    private val phthoresOfTheBook = mapOf(
        Mode.FIRST to listOf("Πα" to 0x1D0BA, "Κε" to 0x1D0BF), // § 63, p. 51
        Mode.SECOND to listOf("Δι" to 0x1D0C3, "Νη" to 0x1D0C4), // § 71, pp. 52–53
        Mode.THIRD to listOf("Εναρμόνια" to 0x1D0CB, "Δικό του σημάδι" to 0x1D0BB), // § 79, pp. 53–54
        Mode.FOURTH to listOf("Πα" to 0x1D0BA, "Βου" to 0x1D0B6, "Δι" to 0x1D0BD), // § 86, p. 55
        Mode.PLAGAL_FIRST to listOf("Κε" to 0x1D0BF, "Εναρμόνια" to 0x1D0CB), // § 94, p. 57
        Mode.PLAGAL_SECOND to listOf("Πα" to 0x1D0C5, "Δι" to 0x1D0C7), // § 102, p. 58
        Mode.VARYS to listOf("Εναρμόνια" to 0x1D0CB, "διατονικός Ζω" to 0x1D0C0), // § 110, p. 60
        Mode.PLAGAL_FOURTH to listOf("Νη" to 0x1D0C1, "υψηλός Νη" to 0x1D0C2), // § 117, p. 61
    )

    @Test
    fun thePhthoresAreTheCommitteesEachWithItsSign() {
        assertEquals(Mode.entries.toSet(), phthoresOfTheBook.keys)
        phthoresOfTheBook.forEach { (mode, inTheBook) ->
            val theory = ModeTheoryCatalog.byKey(mode.key)
            assertEquals(mode.key, inTheBook.map { it.second }, theory.phthoraSigns.map { it.codePoint })
            listOf("values", "values-en").forEach { folder ->
                assertEquals("$folder ${mode.key}", inTheBook.size, shown(folder, theory.phthoresRes).lines().size)
            }
            shown("values", theory.phthoresRes).lines().zip(inTheBook).forEach { (line, phthora) ->
                assertTrue("${mode.key}: $line", Regex("(?<!\\p{L})${phthora.first}(?!\\p{L})") in line)
            }
        }
        assertEquals(PhthoraSign.entries.toSet(), ModeTheoryCatalog.modes.flatMap { it.phthoraSigns }.toSet())
    }

    @Test
    fun theFontOfTheAppHasEverySignInsideTheBoxTheCardDraws() {
        val path = "src/main/res/font/noto_sans_byzantine_music.ttf"
        val file = listOf(File(path), File("app/$path")).first { it.exists() }
        val font = java.awt.Font.createFont(java.awt.Font.TRUETYPE_FONT, file).deriveFont(1000f)
        val context = java.awt.font.FontRenderContext(null, true, true)
        PhthoraSign.entries.forEach { sign ->
            assertTrue(sign.name, font.canDisplay(sign.codePoint))
            val ink = font.createGlyphVector(context, sign.text).visualBounds
            // `PHTHORA_BOX` of `EightModesScreen`, and the viewBox of the Ionic `phthores.component.ts`.
            assertTrue("${sign.name} $ink", java.awt.geom.Rectangle2D.Double(90.0, -740.0, 440.0, 310.0).contains(ink))
        }
    }

    @Test
    fun theEnglishModulationsAttractionsAndPhthoresAreTheGreekOnes() {
        val greek = Regex("(?<!\\p{L})(?:Νη|Πα|Βου|Γα|Δι|Κε|Ζω)(?!\\p{L})|\\d+|δίεση|ύφεση|\\n")
        val english = Regex("\\b(?:Ni|Pa|Vou|Ga|Di|Ke|Zo)\\b|\\d+|raised|lowered|\\n")
        val names = mapOf(
            "Νη" to "Ni", "Πα" to "Pa", "Βου" to "Vou", "Γα" to "Ga", "Δι" to "Di", "Κε" to "Ke", "Ζω" to "Zo",
            "δίεση" to "raised", "ύφεση" to "lowered",
        )
        val rule = R.string.mode_theory_phthores_rule
        ModeTheoryCatalog.modes.flatMap { listOf(it.modulationsRes, it.attractionsRes, it.phthoresRes) }.plus(rule).forEach { id ->
            val inGreek = greek.findAll(shown("values", id)).map { names[it.value] ?: it.value }.toList()
            val inEnglish = english.findAll(shown("values-en", id)).map { it.value }.toList()
            assertEquals(nameOf(id), inGreek, inEnglish)
        }
    }

    /** The text with its line breaks, so that a φθόγγος at the start of a line stands apart from the `\\n` before it. */
    private fun shown(folder: String, id: Int): String = text(folder, id).replace("\\n", "\n")

    private fun nameOf(id: Int): String = R.string::class.java.fields.single { it.getInt(null) == id }.name

    /** The string as `strings.xml` of [folder] writes it, `\\n` left as it stands. */
    private fun text(folder: String, id: Int): String {
        val file = listOf(File("src/main/res/$folder/strings.xml"), File("app/src/main/res/$folder/strings.xml")).first { it.exists() }
        val name = nameOf(id)
        return Regex("""<string name="$name">(.*?)</string>""").find(file.readText())?.groupValues?.get(1)
            ?: error("$folder has no $name")
    }

    private companion object {
        const val GAP = "Δεν το ορίζει η Επιτροπή του 1881"
    }
}
