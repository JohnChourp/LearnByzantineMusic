package com.johnchourp.learnbyzantinemusic.summary_theory.ui

import androidx.annotation.DrawableRes
import androidx.annotation.StringRes
import com.johnchourp.learnbyzantinemusic.R
import com.johnchourp.learnbyzantinemusic.modes.ModeResources
import com.johnchourp.learnbyzantinemusic.music.Mode
import com.johnchourp.learnbyzantinemusic.music.PhthongName

/**
 * Pure-Kotlin data model for the «Μαρτυρίες» (Testimonies) page — no Android/Compose dependencies
 * beyond resource ids, so the phthong→martyria→mode mapping is trivially unit-testable.
 *
 * The badges are not written here (ClickUp `869f5x299`): [badgesFor] derives them from [Mode.openings], the
 * φθόγγοι on which the 1881 Committee has the opening martyria of each mode (ClickUp `1amndjnwyb3`, 49).
 */

/** One mode (ήχος) that starts on a φθόγγος, with a short name and what the page says of it there. */
internal data class ModeBadge(
    @StringRes val nameRes: Int,
    @StringRes val descRes: Int,
)

/** One column of the testimonies row: a phthong, its martyria drawable, an a11y description, and the modes that start there. */
internal data class MartyriaUiModel(
    @StringRes val phthongRes: Int,
    @DrawableRes val drawable: Int,
    @StringRes val contentDescRes: Int,
    val modes: List<ModeBadge>,
)

/**
 * The eight on-screen columns in display order: Νη Πα Βου Γα Δι Κε Ζω Νη΄ — one full octave (διαπασών),
 * which is why it begins and ends on Νη. The two Νη use DIFFERENT drawables (intermediate vs filamentous), as
 * the book has them (§ 13, p. 35): the opening one is πλ. Δ΄'s, and no mode starts on the one of the octave.
 */
internal val TESTIMONY_ROW: List<MartyriaUiModel> = listOf(
    MartyriaUiModel(
        phthongRes = R.string.phthong_ni,
        drawable = ModeResources.martyriaSignRes(PhthongName.NI),
        contentDescRes = R.string.cd_testimonial_ni,
        modes = badgesFor(PhthongName.NI),
    ),
    MartyriaUiModel(
        phthongRes = R.string.phthong_pa,
        drawable = ModeResources.martyriaSignRes(PhthongName.PA),
        contentDescRes = R.string.cd_testimonial_pa,
        modes = badgesFor(PhthongName.PA),
    ),
    MartyriaUiModel(
        phthongRes = R.string.phthong_bou,
        drawable = ModeResources.martyriaSignRes(PhthongName.VOU),
        contentDescRes = R.string.cd_testimonial_bou,
        modes = badgesFor(PhthongName.VOU),
    ),
    MartyriaUiModel(
        phthongRes = R.string.phthong_ga,
        drawable = ModeResources.martyriaSignRes(PhthongName.GA),
        contentDescRes = R.string.cd_testimonial_ga,
        modes = badgesFor(PhthongName.GA),
    ),
    MartyriaUiModel(
        phthongRes = R.string.phthong_di,
        drawable = ModeResources.martyriaSignRes(PhthongName.DI),
        contentDescRes = R.string.cd_testimonial_di,
        modes = badgesFor(PhthongName.DI),
    ),
    MartyriaUiModel(
        phthongRes = R.string.phthong_ke,
        drawable = ModeResources.martyriaSignRes(PhthongName.KE),
        contentDescRes = R.string.cd_testimonial_ke,
        modes = badgesFor(PhthongName.KE),
    ),
    MartyriaUiModel(
        phthongRes = R.string.phthong_zo,
        drawable = ModeResources.martyriaSignRes(PhthongName.ZO),
        contentDescRes = R.string.cd_testimonial_zo,
        modes = badgesFor(PhthongName.ZO),
    ),
    MartyriaUiModel(
        // Same Νη note as the opening column, one octave higher — shown as «Νη΄» to mark the octave close.
        phthongRes = R.string.phthong_ni_high,
        drawable = R.drawable.diatonic_filamentous_testimonial_ni,
        contentDescRes = R.string.cd_testimonial_ni_high,
        modes = emptyList(),
    ),
)

/** The modes that have an opening martyria on [phthong], in the order of the cycle. */
private fun badgesFor(phthong: PhthongName): List<ModeBadge> =
    Mode.entries
        .filter { phthong in it.openings }
        .map { ModeBadge(nameRes = ModeResources.nameRes(it), descRes = ModeResources.openingDescriptionRes(it, phthong)) }
