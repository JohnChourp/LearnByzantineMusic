package com.johnchourp.learnbyzantinemusic.modes

import androidx.annotation.StringRes
import com.johnchourp.learnbyzantinemusic.R

data class TheoryTopic(
    val key: String,
    @StringRes val titleRes: Int,
    @StringRes val bodyRes: Int = 0
)

/**
 * The theory pages of the «8 Ήχοι». Their texts are ours, written from the 1881 Committee with the paragraphs beside
 * each page, in the app's μόρια (owner's decision, 2026-12-23, ClickUp `1amndjnwyb3`, point 51).
 */
object TheoryTopicCatalog {
    const val EXTRA_TOPIC_KEY = "theory_topic_key"

    const val OCTAVE_DIAPASON = "octave_diapason"
    const val MIDDLE_ACUTE_GRAVE_DIAPASON = "middle_acute_grave_diapason"
    const val SCALE = "scale"
    const val TESTIMONIES = "testimonies"
    const val PENTACHORD_TROCHOS = "pentachord_trochos"

    val topics: List<TheoryTopic> = listOf(
        // § 48–49, pp. 47–48.
        TheoryTopic(
            key = OCTAVE_DIAPASON,
            titleRes = R.string.theory_topic_octave_diapason_title,
            bodyRes = R.string.theory_topic_octave_diapason_body
        ),
        // Υπάτη, Μέση, Νήτη: § 7–8, p. 32. The key is the one its stars are kept under.
        TheoryTopic(
            key = MIDDLE_ACUTE_GRAVE_DIAPASON,
            titleRes = R.string.theory_topic_middle_acute_grave_diapason_title,
            bodyRes = R.string.theory_topic_middle_acute_grave_diapason_body
        ),
        // § 3–6, pp. 31–33.
        TheoryTopic(
            key = SCALE,
            titleRes = R.string.theory_topic_scale_title,
            bodyRes = R.string.theory_topic_scale_body
        ),
        // § 13, p. 35.
        TheoryTopic(
            key = TESTIMONIES,
            titleRes = R.string.theory_topic_testimonies_title,
            bodyRes = R.string.theory_topic_testimonies_body
        ),
        // The note of § 49, pp. 47–48; § 55, p. 49; the note of § 80, p. 54.
        TheoryTopic(
            key = PENTACHORD_TROCHOS,
            titleRes = R.string.theory_topic_pentachord_trochos_title,
            bodyRes = R.string.theory_topic_pentachord_trochos_body
        )
    )

    fun byKey(key: String?): TheoryTopic =
        topics.firstOrNull { it.key == key } ?: topics.first()
}
