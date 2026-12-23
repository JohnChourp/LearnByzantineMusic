package com.johnchourp.learnbyzantinemusic.modes

import androidx.annotation.DrawableRes
import androidx.annotation.StringRes
import com.johnchourp.learnbyzantinemusic.R
import com.johnchourp.learnbyzantinemusic.music.Mode

/**
 * The theory page of one [mode]. Its key, title and martyria sign are derived from [Mode] and
 * [ModeResources] (ClickUp `869f5x299`); what is written here is only the theory itself.
 */
data class ModeTheory(
    val mode: Mode,
    @StringRes val subtitleRes: Int,
    @StringRes val apichimaRes: Int,
    @StringRes val heroSummaryRes: Int,
    val styleRows: List<ModeTheoryStyleRow>,
    /**
     * What the 1881 Committee gives for the ήχος: a change of base or a passing to another ήχος, the two that § 118 (p. 62)
     * names, and the second or mixed scale that three of them have.
     */
    @StringRes val modulationsRes: Int,
    /** The attractions (έλξεις) of the 1881 Committee, in μόρια: the book has 36 τμήματα to the διαπασών (§ 4, p. 32), the app 72. */
    @StringRes val attractionsRes: Int,
    /** The φθορές of the ήχος, a line for each: what the φθόγγος it sits on becomes. */
    @StringRes val phthoresRes: Int,
    /** The sign of each line of [phthoresRes]. */
    val phthoraSigns: List<PhthoraSign>,
    @StringRes val ethosRes: Int
) {
    val key: String get() = mode.key

    @get:StringRes
    val titleRes: Int get() = ModeResources.nameRes(mode)

    @get:DrawableRes
    val signRes: Int get() = ModeResources.martyriaSignRes(mode.openings.first())

    @get:StringRes
    val signDescriptionRes: Int get() = ModeResources.openingDescriptionRes(mode, mode.openings.first())
}

data class ModeTheoryStyleRow(
    @StringRes val styleNameRes: Int,
    @StringRes val systemRes: Int,
    @StringRes val scaleRes: Int,
    @StringRes val baseRes: Int,
    @StringRes val dominantsRes: Int,
    /** Where a phrase rests: the imperfect cadences (ατελείς), then the perfect ones (εντελείς). */
    @StringRes val cadencesRes: Int,
    /** Where the hymn ends (τελικές). */
    @StringRes val finalCadencesRes: Int
)

/**
 * The theory of the eight ήχοι. The system, the dominants and the cadences of each style, the modulations, the
 * attractions and the φθορές are what the 1881 Committee writes, with the paragraphs beside each ήχος (owner's decisions,
 * 2026-12-23, ClickUp `1amndjnwybd` and `1amndjnwyb3`); where it writes nothing, `mode_theory_not_stated_by_committee`
 * says so. What all the φθορές share (§ 120, p. 62) is `mode_theory_phthores_rule`. The rest comes from
 * `ΗΧΟΙ.pdf` and is compared with the Committee in ClickUp `1amndjnwyb3`.
 *
 * **The system** is named in the paragraphs of Α΄ and Δ΄ alone, and the heirmologic Πλ. Α΄ takes Κε as Πα, which is
 * the τροχός. All the rest take [GENERAL_SYSTEM], which follows from the general rule: the scale of each of the three
 * genera is two similar tetrachords with a major tone between them (§ 48, p. 47), and that is the system διαπασών
 * (§ 49, pp. 47–48). `ModeTheoryCatalogTest` holds the app's scales to it. Outside that rule are the scales of the book
 * that the app does not have: the second one of Πλ. Α΄ (§ 88), and the mixed ones of Πλ. Β΄ (note of § 96) and of the
 * slow sticheraric Βαρύς (§ 108).
 */
object ModeTheoryCatalog {
    const val EXTRA_MODE_KEY = "mode_key"

    @StringRes private val GENERAL_SYSTEM = R.string.mode_theory_system_diapason

    val modes: List<ModeTheory> = listOf(
        ModeTheory(
            mode = Mode.FIRST,
            subtitleRes = R.string.mode_theory_subtitle_first,
            apichimaRes = R.string.mode_theory_apichima_first_source,
            heroSummaryRes = R.string.mode_theory_summary_first,
            // § 55, p. 49 (the system); § 58, p. 50; § 62, p. 51.
            styleRows = rows(
                eirmologic(
                    system = R.string.mode_theory_system_first,
                    scale = R.string.mode_theory_not_specified,
                    base = R.string.mode_theory_base_pa,
                    dominants = R.string.mode_theory_dominants_first_eirmologic,
                    cadences = R.string.mode_theory_cadences_first_eirmologic,
                    finalCadences = R.string.mode_theory_final_cadences_first_eirmologic
                ),
                sticheraric(
                    system = R.string.mode_theory_system_first,
                    scale = R.string.mode_theory_not_specified,
                    base = R.string.mode_theory_base_pa,
                    dominants = R.string.mode_theory_dominants_first_sticheraric,
                    cadences = R.string.mode_theory_cadences_first_sticheraric,
                    finalCadences = R.string.mode_theory_final_cadences_first_sticheraric
                ),
                papadic(
                    system = R.string.mode_theory_system_first,
                    dominants = R.string.mode_theory_dominants_first_papadic,
                    cadences = R.string.mode_theory_cadences_first_papadic,
                    finalCadences = R.string.mode_theory_final_cadences_first_papadic
                )
            ),
            // § 55, p. 49.
            modulationsRes = R.string.mode_theory_modulations_first,
            // § 59–60, p. 50.
            attractionsRes = R.string.mode_theory_attractions_first,
            // § 63, p. 51.
            phthoresRes = R.string.mode_theory_phthores_first,
            phthoraSigns = listOf(PhthoraSign.DIATONIC_PA, PhthoraSign.DIATONIC_KE),
            ethosRes = R.string.mode_theory_ethos_diatonic
        ),
        ModeTheory(
            mode = Mode.SECOND,
            subtitleRes = R.string.mode_theory_subtitle_second,
            apichimaRes = R.string.mode_theory_apichima_second_source,
            heroSummaryRes = R.string.mode_theory_summary_second,
            // § 67 and § 70, p. 52; the first list of each is given for every style but the heirmologic.
            styleRows = rows(
                eirmologic(
                    scale = R.string.mode_theory_scale_hard_first,
                    base = R.string.mode_theory_base_pa,
                    dominants = R.string.mode_theory_dominants_second_eirmologic,
                    cadences = R.string.mode_theory_cadences_second_eirmologic,
                    finalCadences = R.string.mode_theory_final_cadences_second_eirmologic
                ),
                sticheraric(
                    scale = R.string.mode_theory_scale_soft_second,
                    base = R.string.mode_theory_base_di,
                    dominants = R.string.mode_theory_dominants_second_sticheraric,
                    cadences = R.string.mode_theory_cadences_second_sticheraric,
                    finalCadences = R.string.mode_theory_not_stated_by_committee
                ),
                papadic(
                    dominants = R.string.mode_theory_dominants_second_sticheraric,
                    cadences = R.string.mode_theory_cadences_second_sticheraric,
                    finalCadences = R.string.mode_theory_not_stated_by_committee
                )
            ),
            // § 64, pp. 51–52; the note of § 67 and § 70, p. 52.
            modulationsRes = R.string.mode_theory_modulations_second,
            // § 68, p. 52.
            attractionsRes = R.string.mode_theory_attractions_second,
            // § 71, pp. 52–53.
            phthoresRes = R.string.mode_theory_phthores_second,
            phthoraSigns = listOf(PhthoraSign.SECOND_DI, PhthoraSign.SECOND_NI),
            ethosRes = R.string.mode_theory_ethos_chromatic
        ),
        ModeTheory(
            mode = Mode.THIRD,
            subtitleRes = R.string.mode_theory_subtitle_third,
            apichimaRes = R.string.mode_theory_apichima_third_source,
            heroSummaryRes = R.string.mode_theory_summary_third,
            // § 75 and § 78, p. 53; § 75 names the heirmologic and the sticheraric only.
            styleRows = rows(
                eirmologic(
                    scale = R.string.mode_theory_not_specified,
                    base = R.string.mode_theory_base_ga,
                    dominants = R.string.mode_theory_dominants_third,
                    cadences = R.string.mode_theory_cadences_third,
                    finalCadences = R.string.mode_theory_final_cadences_third
                ),
                sticheraric(
                    scale = R.string.mode_theory_not_specified,
                    base = R.string.mode_theory_base_ga,
                    dominants = R.string.mode_theory_dominants_third,
                    cadences = R.string.mode_theory_cadences_third,
                    finalCadences = R.string.mode_theory_final_cadences_third
                ),
                papadic(
                    dominants = R.string.mode_theory_not_stated_by_committee,
                    cadences = R.string.mode_theory_cadences_third,
                    finalCadences = R.string.mode_theory_final_cadences_third
                )
            ),
            // the note of § 72, p. 53.
            modulationsRes = R.string.mode_theory_modulations_third,
            // § 76, p. 53.
            attractionsRes = R.string.mode_theory_attractions_third,
            // § 79, pp. 53–54; § 119, p. 62, for the second sign.
            phthoresRes = R.string.mode_theory_phthores_third,
            phthoraSigns = listOf(PhthoraSign.ENHARMONIC, PhthoraSign.THIRD),
            ethosRes = R.string.mode_theory_ethos_enharmonic
        ),
        ModeTheory(
            mode = Mode.FOURTH,
            subtitleRes = R.string.mode_theory_subtitle_fourth,
            apichimaRes = R.string.mode_theory_apichima_fourth_source,
            heroSummaryRes = R.string.mode_theory_summary_fourth,
            // § 80 and its note, p. 54 (the system); § 82, p. 54; § 85, p. 55.
            styleRows = rows(
                eirmologic(
                    system = R.string.mode_theory_system_fourth,
                    scale = R.string.mode_theory_not_specified,
                    base = R.string.mode_theory_base_bou,
                    dominants = R.string.mode_theory_dominants_fourth_eirmologic,
                    cadences = R.string.mode_theory_cadences_fourth_eirmologic,
                    finalCadences = R.string.mode_theory_final_cadences_fourth_eirmologic
                ),
                sticheraric(
                    system = R.string.mode_theory_system_fourth,
                    scale = R.string.mode_theory_not_specified,
                    base = R.string.mode_theory_base_pa,
                    dominants = R.string.mode_theory_dominants_fourth_sticheraric,
                    cadences = R.string.mode_theory_cadences_fourth_sticheraric,
                    finalCadences = R.string.mode_theory_final_cadences_fourth_sticheraric
                ),
                papadic(
                    system = R.string.mode_theory_system_fourth,
                    base = R.string.mode_theory_base_di,
                    dominants = R.string.mode_theory_dominants_fourth_papadic,
                    cadences = R.string.mode_theory_cadences_fourth_papadic,
                    finalCadences = R.string.mode_theory_final_cadences_fourth_papadic
                )
            ),
            // the note of § 80, p. 54.
            modulationsRes = R.string.mode_theory_modulations_fourth,
            // § 83, pp. 54–55.
            attractionsRes = R.string.mode_theory_attractions_fourth,
            // § 86, p. 55.
            phthoresRes = R.string.mode_theory_phthores_fourth,
            phthoraSigns = listOf(PhthoraSign.DIATONIC_PA, PhthoraSign.DIATONIC_VOU, PhthoraSign.DIATONIC_DI),
            ethosRes = R.string.mode_theory_ethos_diatonic
        ),
        ModeTheory(
            mode = Mode.PLAGAL_FIRST,
            subtitleRes = R.string.mode_theory_subtitle_plagal_first,
            apichimaRes = R.string.mode_theory_apichima_plagal_first_source,
            heroSummaryRes = R.string.mode_theory_summary_plagal_first,
            // § 91, p. 56 (the system: Κε taken as Πα, which § 55 calls τροχός); § 90, p. 56; § 93, pp. 56–57.
            styleRows = rows(
                eirmologic(
                    system = R.string.mode_theory_system_plagal_first_eirmologic,
                    scale = R.string.mode_theory_not_specified,
                    base = R.string.mode_theory_base_ke,
                    dominants = R.string.mode_theory_dominants_plagal_first_eirmologic,
                    cadences = R.string.mode_theory_cadences_plagal_first_eirmologic,
                    finalCadences = R.string.mode_theory_final_cadences_plagal_first_eirmologic
                ),
                sticheraric(
                    scale = R.string.mode_theory_scale_diatonic,
                    base = R.string.mode_theory_base_pa,
                    dominants = R.string.mode_theory_dominants_plagal_first_sticheraric,
                    cadences = R.string.mode_theory_cadences_plagal_first_sticheraric,
                    finalCadences = R.string.mode_theory_final_cadences_plagal_first_sticheraric
                ),
                papadic(
                    dominants = R.string.mode_theory_dominants_plagal_first_sticheraric,
                    cadences = R.string.mode_theory_cadences_plagal_first_sticheraric,
                    finalCadences = R.string.mode_theory_final_cadences_plagal_first_sticheraric
                )
            ),
            // § 88 and § 91, p. 56.
            modulationsRes = R.string.mode_theory_modulations_plagal_first,
            // § 91, p. 56.
            attractionsRes = R.string.mode_theory_attractions_plagal_first,
            // § 94, p. 57; § 119, p. 62, for its own diatonic one.
            phthoresRes = R.string.mode_theory_phthores_plagal_first,
            phthoraSigns = listOf(PhthoraSign.DIATONIC_KE, PhthoraSign.ENHARMONIC),
            ethosRes = R.string.mode_theory_ethos_diatonic
        ),
        ModeTheory(
            mode = Mode.PLAGAL_SECOND,
            subtitleRes = R.string.mode_theory_subtitle_plagal_second,
            apichimaRes = R.string.mode_theory_apichima_plagal_second_source,
            heroSummaryRes = R.string.mode_theory_summary_plagal_second,
            // § 98, p. 57; § 101, p. 58.
            styleRows = rows(
                eirmologic(
                    scale = R.string.mode_theory_scale_soft_second,
                    base = R.string.mode_theory_base_di,
                    dominants = R.string.mode_theory_dominants_plagal_second_eirmologic,
                    cadences = R.string.mode_theory_cadences_plagal_second_eirmologic,
                    finalCadences = R.string.mode_theory_final_cadences_plagal_second_eirmologic
                ),
                sticheraric(
                    scale = R.string.mode_theory_scale_hard_first,
                    base = R.string.mode_theory_base_pa,
                    dominants = R.string.mode_theory_dominants_plagal_second_sticheraric,
                    cadences = R.string.mode_theory_cadences_plagal_second_sticheraric,
                    finalCadences = R.string.mode_theory_final_cadences_plagal_second_sticheraric
                ),
                papadic(
                    dominants = R.string.mode_theory_dominants_plagal_second_sticheraric,
                    cadences = R.string.mode_theory_cadences_plagal_second_sticheraric,
                    finalCadences = R.string.mode_theory_final_cadences_plagal_second_sticheraric
                )
            ),
            // § 95, the note of § 96, and § 98, p. 57.
            modulationsRes = R.string.mode_theory_modulations_plagal_second,
            // § 99, p. 58.
            attractionsRes = R.string.mode_theory_attractions_plagal_second,
            // § 102, p. 58.
            phthoresRes = R.string.mode_theory_phthores_plagal_second,
            phthoraSigns = listOf(PhthoraSign.PLAGAL_SECOND_PA, PhthoraSign.PLAGAL_SECOND_DI),
            ethosRes = R.string.mode_theory_ethos_chromatic
        ),
        ModeTheory(
            mode = Mode.VARYS,
            subtitleRes = R.string.mode_theory_subtitle_varys,
            apichimaRes = R.string.mode_theory_apichima_varys_source,
            heroSummaryRes = R.string.mode_theory_summary_varys,
            // § 106, p. 59; § 109, p. 60; the papadic is the diatonic Βαρύς.
            styleRows = rows(
                eirmologic(
                    scale = R.string.mode_theory_not_specified,
                    base = R.string.mode_theory_base_ga,
                    dominants = R.string.mode_theory_dominants_varys,
                    cadences = R.string.mode_theory_cadences_varys,
                    finalCadences = R.string.mode_theory_final_cadences_varys
                ),
                sticheraric(
                    scale = R.string.mode_theory_scale_enharmonic,
                    base = R.string.mode_theory_base_ga,
                    dominants = R.string.mode_theory_dominants_varys,
                    cadences = R.string.mode_theory_cadences_varys,
                    finalCadences = R.string.mode_theory_final_cadences_varys
                ),
                papadic(
                    base = R.string.mode_theory_base_zo,
                    dominants = R.string.mode_theory_dominants_varys_papadic,
                    cadences = R.string.mode_theory_cadences_varys_papadic,
                    finalCadences = R.string.mode_theory_final_cadences_varys_papadic
                )
            ),
            // § 103, pp. 58–59; § 108, p. 60.
            modulationsRes = R.string.mode_theory_modulations_varys,
            // § 107, p. 59.
            attractionsRes = R.string.mode_theory_attractions_varys,
            // § 110, p. 60.
            phthoresRes = R.string.mode_theory_phthores_varys,
            phthoraSigns = listOf(PhthoraSign.ENHARMONIC, PhthoraSign.DIATONIC_ZO),
            ethosRes = R.string.mode_theory_ethos_enharmonic
        ),
        ModeTheory(
            mode = Mode.PLAGAL_FOURTH,
            subtitleRes = R.string.mode_theory_subtitle_plagal_fourth,
            apichimaRes = R.string.mode_theory_apichima_plagal_fourth_source,
            heroSummaryRes = R.string.mode_theory_summary_plagal_fourth,
            // § 113 and § 116, p. 61, the same for every style.
            styleRows = rows(
                eirmologic(
                    scale = R.string.mode_theory_not_specified,
                    base = R.string.mode_theory_base_ni,
                    dominants = R.string.mode_theory_dominants_plagal_fourth,
                    cadences = R.string.mode_theory_cadences_plagal_fourth,
                    finalCadences = R.string.mode_theory_final_cadences_plagal_fourth
                ),
                sticheraric(
                    scale = R.string.mode_theory_not_specified,
                    base = R.string.mode_theory_base_ga_as_ni,
                    dominants = R.string.mode_theory_dominants_plagal_fourth,
                    cadences = R.string.mode_theory_cadences_plagal_fourth,
                    finalCadences = R.string.mode_theory_final_cadences_plagal_fourth
                ),
                papadic(
                    dominants = R.string.mode_theory_dominants_plagal_fourth,
                    cadences = R.string.mode_theory_cadences_plagal_fourth,
                    finalCadences = R.string.mode_theory_final_cadences_plagal_fourth
                )
            ),
            // § 111, p. 60.
            modulationsRes = R.string.mode_theory_modulations_plagal_fourth,
            // § 114, p. 61.
            attractionsRes = R.string.mode_theory_attractions_plagal_fourth,
            // § 117, p. 61.
            phthoresRes = R.string.mode_theory_phthores_plagal_fourth,
            phthoraSigns = listOf(PhthoraSign.DIATONIC_NI, PhthoraSign.DIATONIC_HIGH_NI),
            ethosRes = R.string.mode_theory_ethos_diatonic
        )
    )

    fun byKey(key: String?): ModeTheory =
        modes.firstOrNull { it.key == key } ?: modes.first()

    private fun rows(
        eirmologic: ModeTheoryStyleRow,
        sticheraric: ModeTheoryStyleRow,
        papadic: ModeTheoryStyleRow
    ): List<ModeTheoryStyleRow> = listOf(eirmologic, sticheraric, papadic)

    private fun eirmologic(
        @StringRes system: Int = GENERAL_SYSTEM,
        @StringRes scale: Int,
        @StringRes base: Int,
        @StringRes dominants: Int,
        @StringRes cadences: Int,
        @StringRes finalCadences: Int
    ): ModeTheoryStyleRow = ModeTheoryStyleRow(
        styleNameRes = R.string.mode_theory_style_eirmologic,
        systemRes = system,
        scaleRes = scale,
        baseRes = base,
        dominantsRes = dominants,
        cadencesRes = cadences,
        finalCadencesRes = finalCadences
    )

    private fun sticheraric(
        @StringRes system: Int = GENERAL_SYSTEM,
        @StringRes scale: Int,
        @StringRes base: Int,
        @StringRes dominants: Int,
        @StringRes cadences: Int,
        @StringRes finalCadences: Int
    ): ModeTheoryStyleRow = ModeTheoryStyleRow(
        styleNameRes = R.string.mode_theory_style_sticheraric,
        systemRes = system,
        scaleRes = scale,
        baseRes = base,
        dominantsRes = dominants,
        cadencesRes = cadences,
        finalCadencesRes = finalCadences
    )

    private fun papadic(
        @StringRes system: Int = GENERAL_SYSTEM,
        @StringRes scale: Int = R.string.mode_theory_not_specified,
        @StringRes base: Int = R.string.mode_theory_not_specified,
        @StringRes dominants: Int,
        @StringRes cadences: Int,
        @StringRes finalCadences: Int
    ): ModeTheoryStyleRow = ModeTheoryStyleRow(
        styleNameRes = R.string.mode_theory_style_papadic,
        systemRes = system,
        scaleRes = scale,
        baseRes = base,
        dominantsRes = dominants,
        cadencesRes = cadences,
        finalCadencesRes = finalCadences
    )
}
