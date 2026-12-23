package com.johnchourp.learnbyzantinemusic.music

import com.johnchourp.learnbyzantinemusic.modes.EightModeScaleDefinitions
import com.johnchourp.learnbyzantinemusic.modes.ModeScaleDefinition

/**
 * The eight ήχοι, as a closed set (ClickUp `869f4tpxj`) — and the one place their facts are written
 * (ClickUp `869f5x299`): every other list of the modes in the app is derived from this enum.
 *
 * ## Why an enum and not a map key
 *
 * The modes were addressed by string keys (`"first"`, `"plagal_second"`), and every lookup returned
 * a nullable that each call site handled differently — some `?: error(...)`, some falling back to
 * the first mode. A typo produced a runtime surprise rather than a compile error, and "is this
 * string a mode key, a topic key or a theory key?" was answerable only by reading.
 *
 * There are exactly eight and there will not be a ninth, so the set belongs in the type system.
 *
 * ## What a mode carries
 *
 * - [key] — the stored/lookup spelling. **Frozen**: it is inside preference names
 *   (`mode_base_shift_moria_<key>`) and the Anastasimatarion catalog; renaming one would silently
 *   reset a user's «Μεταφορά βάσης» for that mode.
 * - [number] — 1 … 8 in the order of the liturgical cycle, which is also the order of the entries.
 *   The calendar's tone index is `number − 1`: [ofToneIndex].
 * - [openings] — the φθόγγοι of the mode's opening martyria (αρκτική μαρτυρία), as the 1881 Committee
 *   prints it: § 57, p. 50 · § 66, p. 52 · § 74, p. 53 · § 81, p. 54 · § 89, p. 56 · § 97, p. 57 ·
 *   § 105, p. 59 · § 112, p. 61. The sign of Β΄ names no φθόγγος, so it has the base (§ 64, p. 51). The
 *   «Μαρτυρίες» page shows the mode under each. Not where the phthong analysis starts, which is the
 *   ison's base (`ModeScalePositions`).
 * - [anastasimatarionFolder] — the folder of the mode's recordings under «Αναστασιματάριο».
 *   **Frozen, byte for byte**: those folders exist on users' devices, and «Α΄» ends in U+0384 GREEK
 *   TONOS, not an apostrophe. Never normalise it.
 * - [scale] — from `EightModeScaleDefinitions.SCALE_BY_MODE`, the one mode → scale table.
 *
 * Android resources (the name, and what the page says of each opening) are mapped in `modes/ModeResources`,
 * so this enum stays free of `R`. Derived from here: the calendar's tone names, `AnastasimatarionLabels`,
 * `HymnFolders`, `ModeScalePositions`, `ModeTheoryCatalog`, the «Μαρτυρίες» badges and the rows of
 * `EIGHT_MODES`, whose genus DISPLAY order stays deliberately its own. The Anastasimatarion generator
 * script is checked against this list by a test.
 *
 * ## An unknown key
 *
 * [fromKey] is the one parse boundary: a key that names no mode is null there, and each caller says
 * what that means. A value read back from storage falls back explicitly (a corrupted preference must
 * never crash the screen); a key the app produced itself goes through [of], which throws.
 */
enum class Mode(
    val key: String,
    val number: Int,
    val openings: List<PhthongName>,
    val anastasimatarionFolder: String,
) {
    FIRST("first", 1, listOf(PhthongName.PA, PhthongName.KE), "Ήχος Α΄"),
    SECOND("second", 2, listOf(PhthongName.DI), "Ήχος Β΄"),
    THIRD("third", 3, listOf(PhthongName.GA), "Ήχος Γ΄"),
    FOURTH("fourth", 4, listOf(PhthongName.PA, PhthongName.VOU, PhthongName.DI), "Ήχος Δ΄"),
    PLAGAL_FIRST("plagal_first", 5, listOf(PhthongName.PA), "Ήχος πλ. Α΄"),
    PLAGAL_SECOND("plagal_second", 6, listOf(PhthongName.PA), "Ήχος πλ. Β΄"),
    VARYS("varys", 7, listOf(PhthongName.GA, PhthongName.ZO), "Ήχος Βαρύς"),
    PLAGAL_FOURTH("plagal_fourth", 8, listOf(PhthongName.NI), "Ήχος πλ. Δ΄");

    /** The mode's scale: `EightModeScaleDefinitions.SCALE_BY_MODE` is the only mode → scale table. */
    val scale: ModeScaleDefinition get() = EightModeScaleDefinitions.SCALE_BY_MODE.getValue(this)

    companion object {
        /** Boundary parser: a stored or catalog key → the mode, or null when it names none. */
        fun fromKey(key: String?): Mode? = entries.firstOrNull { it.key == key }

        /** A key the app produced itself: one that names no mode is a bug, so it throws. */
        fun of(key: String): Mode =
            fromKey(key) ?: throw IllegalArgumentException("\"$key\" is not a mode key")

        /** The mode of the calendar's tone index: 0 = Α΄ … 7 = Πλ. Δ΄, i.e. [number] − 1. */
        fun ofToneIndex(toneIndex: Int): Mode =
            entries.firstOrNull { it.number == toneIndex + 1 }
                ?: throw IllegalArgumentException("$toneIndex is not a tone index (0 … 7)")
    }
}
