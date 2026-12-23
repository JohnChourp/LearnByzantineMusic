package com.johnchourp.learnbyzantinemusic.modes

import androidx.annotation.DrawableRes
import androidx.annotation.StringRes
import com.johnchourp.learnbyzantinemusic.R
import com.johnchourp.learnbyzantinemusic.music.Mode
import com.johnchourp.learnbyzantinemusic.music.PhthongName

/**
 * The Android resources of each [Mode], in one place (ClickUp `869f5x299`): its name, and what
 * «Μαρτυρίες» says of each of its openings, with the sign of the φθόγγος.
 *
 * They are kept out of the enum so the domain type does not depend on `R`, and in ONE file so no
 * screen keeps its own copy: the calendar's tone names, the Anastasimatarion's labels, the theory
 * page, the «Μαρτυρίες» badges and the 8 Ήχοι rows all read them from here. Every `when` is
 * exhaustive, so a mode cannot exist without its resources.
 */
object ModeResources {

    @StringRes
    fun nameRes(mode: Mode): Int = when (mode) {
        Mode.FIRST -> R.string.mode_first
        Mode.SECOND -> R.string.mode_second
        Mode.THIRD -> R.string.mode_third
        Mode.FOURTH -> R.string.mode_fourth
        Mode.PLAGAL_FIRST -> R.string.mode_plagal_first
        Mode.PLAGAL_SECOND -> R.string.mode_plagal_second
        Mode.VARYS -> R.string.mode_varys
        Mode.PLAGAL_FOURTH -> R.string.mode_plagal_fourth
    }

    /** The sign «Μαρτυρίες» draws for the φθόγγος: Νη to Κε of the Μέση and Ζω of the Νήτη (§ 13, p. 35). */
    @DrawableRes
    fun martyriaSignRes(phthong: PhthongName): Int = when (phthong) {
        PhthongName.NI -> R.drawable.diatonic_intermediates_testimonial_ni
        PhthongName.PA -> R.drawable.diatonic_intermediates_testimonial_pa
        PhthongName.VOU -> R.drawable.diatonic_intermediates_testimonial_bou
        PhthongName.GA -> R.drawable.diatonic_intermediates_testimonial_ga
        PhthongName.DI -> R.drawable.diatonic_intermediates_testimonial_di
        PhthongName.KE -> R.drawable.diatonic_intermediates_testimonial_ke
        PhthongName.ZO -> R.drawable.diatonic_filamentous_testimonial_zo
    }

    /** What the «Μαρτυρίες» badge says of the mode under [opening], one of its [Mode.openings]. */
    @StringRes
    fun openingDescriptionRes(mode: Mode, opening: PhthongName): Int = when (mode) {
        Mode.FIRST ->
            if (opening == PhthongName.KE) R.string.mode_theory_sign_first_ke_desc else R.string.mode_theory_sign_first_pa_desc
        Mode.SECOND -> R.string.mode_theory_sign_second_desc
        Mode.THIRD -> R.string.mode_theory_sign_third_desc
        Mode.FOURTH -> when (opening) {
            PhthongName.PA -> R.string.mode_theory_sign_fourth_pa_desc
            PhthongName.DI -> R.string.mode_theory_sign_fourth_di_desc
            else -> R.string.mode_theory_sign_fourth_vou_desc
        }
        Mode.PLAGAL_FIRST -> R.string.mode_theory_sign_plagal_first_desc
        Mode.PLAGAL_SECOND -> R.string.mode_theory_sign_plagal_second_desc
        Mode.VARYS ->
            if (opening == PhthongName.ZO) R.string.mode_theory_sign_varys_zo_desc else R.string.mode_theory_sign_varys_ga_desc
        Mode.PLAGAL_FOURTH -> R.string.mode_theory_sign_plagal_fourth_desc
    }
}
