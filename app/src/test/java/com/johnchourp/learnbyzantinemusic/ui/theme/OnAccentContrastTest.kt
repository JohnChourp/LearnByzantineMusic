package com.johnchourp.learnbyzantinemusic.ui.theme

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.compositeOver
import com.johnchourp.learnbyzantinemusic.docs.KotlinSource
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Text and icons on a filled accent (ClickUp `1amndjnuyk4`).
 *
 * Forty places wrote a fixed white on [LbmPalette.brown] or another accent. That was right while the light theme was
 * the only one; on the dark palettes the accents are light, and «Σήμερα» measured 1.8:1 in dark and 1.36:1 in high
 * contrast. They now take [LbmPalette.onAccent], and this holds both halves: that the colour reads on every accent
 * it is drawn on, and that no screen goes back to a fixed white.
 */
class OnAccentContrastTest {

    private val palettes = listOf(
        "light" to LbmPalette.light,
        "dark" to LbmPalette.dark,
        "highContrast" to LbmPalette.highContrast,
    )

    /** Every accent the app fills and writes on. */
    private fun filledAccents(p: LbmPalette) = listOf(
        "brown" to p.brown,
        "brownSoft" to p.brownSoft,
        "measureBar" to p.measureBar,
        "gold" to p.accentGoldContent,
        "purple" to p.accentPurpleContent,
        "blue" to p.accentBlueContent,
        "orange" to p.accentOrangeContent,
    )

    @Test
    fun onAccentIsReadableOnEveryFilledAccent() {
        val failures = palettes.flatMap { (name, palette) ->
            filledAccents(palette).mapNotNull { (accent, ground) ->
                val ratio = Wcag.contrast(palette.onAccent, ground)
                if (ratio >= Wcag.TEXT_AA) null
                else "$name/$accent is ${"%.2f".format(ratio)}:1, needs ${Wcag.TEXT_AA}:1"
            }
        }
        assertEquals(emptyList<String>(), failures)
    }

    @Test
    fun theCheckRejectsTheWhiteThatShipped() {
        // Negative control: white on every accent of the dark palettes must fail the threshold used above.
        listOf(LbmPalette.dark, LbmPalette.highContrast).flatMap(::filledAccents).forEach { (accent, ground) ->
            val ratio = Wcag.contrast(Color.White, ground)
            assertTrue("white on $accent measured ${"%.2f".format(ratio)}:1", ratio < Wcag.TEXT_AA)
        }
    }

    @Test
    fun theLightThemeStillWritesInWhite() {
        assertEquals(Color.White, LbmPalette.light.onAccent)
    }

    @Test
    fun thePlayersSpinnerIsTheBrownThatReadsOnTheDisabledButton() {
        // The spinner shows only while the button is disabled: Material 3 draws that ground as onSurface at 10 %. A
        // graphic needs 3:1.
        palettes.forEach { (name, palette) ->
            val ground = palette.textPrimary.copy(alpha = 0.10f).compositeOver(palette.surface)
            val ratio = Wcag.contrast(palette.brown, ground)
            assertTrue("$name: the brown is ${"%.2f".format(ratio)}:1, needs 3:1", ratio >= 3.0)
            assertTrue("$name: onAccent would do", Wcag.contrast(palette.onAccent, ground) < 3.0)
        }
        val card = KotlinSource.mainRoot
            .resolve("com/johnchourp/learnbyzantinemusic/recordings/ui/components/RecordingPlayerCard.kt")
        val spinners = Regex("""CircularProgressIndicator\(.*""").findAll(KotlinSource.withoutComments(card.readText()))
            .map { it.value }.toList()
        assertEquals(1, spinners.size)
        assertTrue(spinners.single(), "color = LbmBrown)" in spinners.single())
    }

    /** A fixed white, in any of the ways the code can spell one. */
    private val fixedWhite = Regex("""\bColor\.(White|WHITE)\b|\bColor\(0x[Ff]{8}\)""")

    /**
     * The fixed whites that are right in every theme, by file: the white paper under the neume drawings, whose ink is
     * dark, and under a lectern page; the calendar's selected day, on a blue that does not follow the theme (5.75:1);
     * and the palette's own.
     */
    private val fixedWhites = mapOf(
        "calendar/ui/WeeklyModeCalendarScreen.kt" to 2,
        "lectern/LecternDocument.kt" to 1,
        "lessons/ui/ClimbingCompositionsScreen.kt" to 2,
        "summary_theory/ui/AscentsScreen.kt" to 2,
        "summary_theory/ui/DescentsScreen.kt" to 2,
        "summary_theory/ui/QualityScreen.kt" to 3,
        "summary_theory/ui/TestimoniesScreen.kt" to 1,
        "summary_theory/ui/TimeScreen.kt" to 2,
        "ui/components/LessonScaffold.kt" to 1,
        "ui/theme/LbmPalette.kt" to 2, // onAccent itself, and the high contrast text
    )

    @Test
    fun noScreenWritesAFixedWhiteOnAnAccent() {
        val root = KotlinSource.mainRoot.resolve("com/johnchourp/learnbyzantinemusic")
        val found = root.walkTopDown().filter { it.extension == "kt" }.mapNotNull { file ->
            val count = fixedWhite.findAll(KotlinSource.withoutComments(file.readText())).count()
            if (count == 0) null else file.relativeTo(root).invariantSeparatorsPath to count
        }.toMap()
        assertEquals("text or an icon on an accent takes LbmOnAccent; a white ground is added above", fixedWhites, found)
    }

    @Test
    fun theGuardSeesEverySpellingOfWhite() {
        // Negative control for the guard itself.
        listOf("tint = Color.White,", "contentColor = Color(0xFFFFFFFF),", "eraseColor(Color.WHITE)")
            .forEach { assertTrue(it, fixedWhite.containsMatchIn(it)) }
        listOf("tint = LbmOnAccent,", "Color(0xFFFFFCF7)", "Color.Transparent")
            .forEach { assertFalse(it, fixedWhite.containsMatchIn(it)) }
    }
}
