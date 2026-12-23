package com.johnchourp.learnbyzantinemusic.summary_theory.ui

import com.johnchourp.learnbyzantinemusic.R
import com.johnchourp.learnbyzantinemusic.music.Mode
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Test

/**
 * Locks the phthong→martyria→mode mapping that drives the «Μαρτυρίες» (Testimonies) page, so that each
 * mode stands where the 1881 Committee has it and the octave row keeps its Νη…Νη΄ shape.
 */
class TestimoniesModelTest {

    @Test
    fun rowWalksOneOctaveOfEightColumns() {
        assertEquals(8, TESTIMONY_ROW.size)
        // Begins on Νη and ends on Νη΄ (the same note one octave higher) — the octave wrap, labelled distinctly.
        assertEquals(R.string.phthong_ni, TESTIMONY_ROW.first().phthongRes)
        assertEquals(R.string.phthong_ni_high, TESTIMONY_ROW.last().phthongRes)
        assertNotEquals(TESTIMONY_ROW.first().phthongRes, TESTIMONY_ROW.last().phthongRes)
        // …and the two Νη use DIFFERENT drawables (intermediate vs filamentous).
        assertNotEquals(TESTIMONY_ROW.first().drawable, TESTIMONY_ROW.last().drawable)
        assertEquals(R.drawable.diatonic_intermediates_testimonial_ni, TESTIMONY_ROW.first().drawable)
        assertEquals(R.drawable.diatonic_filamentous_testimonial_ni, TESTIMONY_ROW.last().drawable)
    }

    @Test
    fun everyColumnNamesTheModesThatStartThere() {
        assertEquals(
            listOf(
                listOf(R.string.mode_plagal_fourth),
                listOf(R.string.mode_first, R.string.mode_fourth, R.string.mode_plagal_first, R.string.mode_plagal_second),
                listOf(R.string.mode_fourth),
                listOf(R.string.mode_third, R.string.mode_varys),
                listOf(R.string.mode_second, R.string.mode_fourth),
                listOf(R.string.mode_first),
                listOf(R.string.mode_varys),
                emptyList(),
            ),
            TESTIMONY_ROW.map { column -> column.modes.map { it.nameRes } },
        )
        assertEquals(R.string.cd_testimonial_ni_high, TESTIMONY_ROW.last().contentDescRes)
    }

    @Test
    fun everyColumnDrawsItsOwnSignAndEveryBadgeHasATextOfItsOwn() {
        assertEquals(8, TESTIMONY_ROW.map { it.drawable }.toSet().size)
        assertEquals(8, TESTIMONY_ROW.map { it.contentDescRes }.toSet().size)
        val badges = TESTIMONY_ROW.flatMap { it.modes }
        assertEquals(Mode.entries.sumOf { it.openings.size }, badges.size)
        assertEquals(badges.size, badges.map { it.descRes }.toSet().size)
    }

    @Test
    fun aModeOfSeveralOpeningsSaysUnderEachTheOneOfThatColumn() {
        val texts = { nameRes: Int ->
            TESTIMONY_ROW.map { column -> column.modes.firstOrNull { it.nameRes == nameRes }?.descRes }
        }
        val firstPa = R.string.mode_theory_sign_first_pa_desc
        val firstKe = R.string.mode_theory_sign_first_ke_desc
        assertEquals(listOf(null, firstPa, null, null, null, firstKe, null, null), texts(R.string.mode_first))
        val fourthPa = R.string.mode_theory_sign_fourth_pa_desc
        val fourthVou = R.string.mode_theory_sign_fourth_vou_desc
        val fourthDi = R.string.mode_theory_sign_fourth_di_desc
        assertEquals(listOf(null, fourthPa, fourthVou, null, fourthDi, null, null, null), texts(R.string.mode_fourth))
        val varysGa = R.string.mode_theory_sign_varys_ga_desc
        val varysZo = R.string.mode_theory_sign_varys_zo_desc
        assertEquals(listOf(null, null, null, varysGa, null, null, varysZo, null), texts(R.string.mode_varys))
    }
}
