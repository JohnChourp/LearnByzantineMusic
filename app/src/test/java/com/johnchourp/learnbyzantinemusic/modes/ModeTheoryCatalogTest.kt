package com.johnchourp.learnbyzantinemusic.modes

import com.johnchourp.learnbyzantinemusic.R
import com.johnchourp.learnbyzantinemusic.music.Mode
import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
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
        val greek = Regex("Νη|Πα|Βου|Γα|Δι|Κε|Ζω")
        val english = Regex("\\b(Ni|Pa|Vou|Ga|Di|Ke|Zo)\\b")
        val order = listOf("Νη" to "Ni", "Πα" to "Pa", "Βου" to "Vou", "Γα" to "Ga", "Δι" to "Di", "Κε" to "Ke", "Ζω" to "Zo").toMap()
        ModeTheoryCatalog.modes.flatMap { it.styleRows }
            .flatMap { listOf(it.dominantsRes, it.cadencesRes, it.finalCadencesRes) }.distinct().forEach { id ->
                val inGreek = greek.findAll(text("values", id)).map { order.getValue(it.value) }.toList()
                val inEnglish = english.findAll(text("values-en", id)).map { it.value }.toList()
                assertEquals(nameOf(id), inGreek, inEnglish)
            }
    }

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
