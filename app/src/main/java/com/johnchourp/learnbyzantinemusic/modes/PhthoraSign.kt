package com.johnchourp.learnbyzantinemusic.modes

/**
 * The signs of the φθορές, as the 1881 Committee prints them (§ 119, p. 62; ClickUp `1amndjnwyb3`, point 14). Each is the
 * character of the app's own font (`noto_sans_byzantine_music`, SIL OFL 1.1) that has the same shape; the names are what
 * the book says the φθόγγος becomes.
 */
enum class PhthoraSign(val codePoint: Int) {
    DIATONIC_PA(0x1D0BA),
    DIATONIC_VOU(0x1D0B6),
    DIATONIC_DI(0x1D0BD),
    DIATONIC_KE(0x1D0BF),
    DIATONIC_ZO(0x1D0C0),
    DIATONIC_NI(0x1D0C1),
    DIATONIC_HIGH_NI(0x1D0C2),
    SECOND_DI(0x1D0C3),
    SECOND_NI(0x1D0C4),
    PLAGAL_SECOND_PA(0x1D0C5),
    PLAGAL_SECOND_DI(0x1D0C7),
    ENHARMONIC(0x1D0CB),

    /** The one that § 119 gives to Γ΄ beside the enharmonic, without a word on what it does. */
    THIRD(0x1D0BB);

    val text: String get() = String(Character.toChars(codePoint))
}
