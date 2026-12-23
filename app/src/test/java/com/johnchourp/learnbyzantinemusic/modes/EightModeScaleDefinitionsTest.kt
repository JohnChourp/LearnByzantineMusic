package com.johnchourp.learnbyzantinemusic.modes

import com.johnchourp.learnbyzantinemusic.music.Phthong
import com.johnchourp.learnbyzantinemusic.music.PhthongName
import org.junit.Assert.assertEquals
import org.junit.Test

class EightModeScaleDefinitionsTest {
    @Test
    fun `mode scale catalog uses corrected genera bases and intervals`() {
        assertScale(
            modeId = "first",
            expectedGenus = ModeScaleGenus.DIATONIC,
            expectedBase = ModeScaleBase.PA,
            expectedIntervals = listOf(10, 8, 12, 12, 10, 8, 12)
        )
        assertScale(
            modeId = "second",
            expectedGenus = ModeScaleGenus.SOFT_CHROMATIC,
            expectedBase = ModeScaleBase.NI,
            expectedIntervals = listOf(8, 14, 8, 12, 8, 14, 8)
        )
        assertScale(
            modeId = "third",
            expectedGenus = ModeScaleGenus.ENHARMONIC,
            expectedBase = ModeScaleBase.NI,
            expectedIntervals = listOf(12, 12, 6, 12, 12, 6, 12)
        )
        assertScale(
            modeId = "fourth",
            expectedGenus = ModeScaleGenus.DIATONIC,
            expectedBase = ModeScaleBase.PA,
            expectedIntervals = listOf(10, 8, 12, 12, 10, 8, 12)
        )
        assertScale(
            modeId = "plagal_first",
            expectedGenus = ModeScaleGenus.DIATONIC,
            expectedBase = ModeScaleBase.PA,
            expectedIntervals = listOf(10, 8, 12, 12, 10, 8, 12)
        )
        assertScale(
            modeId = "plagal_second",
            expectedGenus = ModeScaleGenus.HARD_CHROMATIC,
            expectedBase = ModeScaleBase.PA,
            expectedIntervals = listOf(6, 20, 4, 12, 6, 20, 4)
        )
        assertScale(
            modeId = "varys",
            expectedGenus = ModeScaleGenus.ENHARMONIC,
            expectedBase = ModeScaleBase.NI,
            expectedIntervals = listOf(12, 6, 12, 12, 12, 6, 12)
        )
        assertScale(
            modeId = "plagal_fourth",
            expectedGenus = ModeScaleGenus.DIATONIC,
            expectedBase = ModeScaleBase.PA,
            expectedIntervals = listOf(10, 8, 12, 12, 10, 8, 12)
        )
    }

    @Test
    fun `three octave labels are base aware`() {
        val paBasedLabels = EightModeScaleDefinitions.DIATONIC.ascendingPhthongs(octaves = 3)
        assertEquals(22, paBasedLabels.size)
        assertEquals("Πα,", paBasedLabels.first())
        assertEquals("Πα΄΄", paBasedLabels.last())
        assertEquals(listOf("Πα,", "Βου,", "Γα,", "Δι,", "Κε,", "Ζω,", "Νη", "Πα"), paBasedLabels.take(8))

        val niBasedLabels = EightModeScaleDefinitions.ENHARMONIC.ascendingPhthongs(octaves = 3)
        assertEquals(22, niBasedLabels.size)
        assertEquals("Νη,", niBasedLabels.first())
        assertEquals("Νη΄΄", niBasedLabels.last())
        assertEquals(listOf("Νη,", "Πα,", "Βου,", "Γα,", "Δι,", "Κε,", "Ζω,", "Νη"), niBasedLabels.take(8))
    }

    @Test
    fun `the two chromatic scales are the 1881 Committee's, step by step`() {
        // Its book counts 36 τμήματα to the octave, the app 72 μόρια: § 65 (p. 52) for Β΄, § 96 (p. 57) for Πλ. Β΄.
        val second = mapOf("Νη" to 4, "Πα" to 7, "Βου" to 4, "Γα" to 6, "Δι" to 4, "Κε" to 7, "Ζω" to 4)
        val plagalSecond = mapOf("Πα" to 3, "Βου" to 10, "Γα" to 2, "Δι" to 6, "Κε" to 3, "Ζω" to 10, "Νη" to 2)
        fun steps(modeId: String) =
            EightModeScaleDefinitions.MODE_SCALES.getValue(modeId).intervalPairs().associate { it.from to it.moria }
        assertEquals(second.mapValues { it.value * 2 }, steps("second"))
        assertEquals(plagalSecond.mapValues { it.value * 2 }, steps("plagal_second"))
    }

    @Test
    fun `the two enharmonic scales are the 1881 Committee's and differ only in their Βου`() {
        // In τμήματα: § 73 (p. 53) for Γ΄; the Πρόλογος (pp. 20–21) and § 48 (p. 47) for Βαρύς.
        val third = mapOf("Νη" to 6, "Πα" to 6, "Βου" to 3, "Γα" to 6, "Δι" to 6, "Κε" to 3, "Ζω" to 6)
        val varys = mapOf("Νη" to 6, "Πα" to 3, "Βου" to 6, "Γα" to 6, "Δι" to 6, "Κε" to 3, "Ζω" to 6)
        fun scale(modeId: String) = EightModeScaleDefinitions.MODE_SCALES.getValue(modeId)
        fun steps(modeId: String) = scale(modeId).intervalPairs().associate { it.from to it.moria }
        assertEquals(third.mapValues { it.value * 2 }, steps("third"))
        assertEquals(varys.mapValues { it.value * 2 }, steps("varys"))

        fun moria(modeId: String) =
            scale(modeId).ladder(octaves = 3).steps.associate { it.phthong to it.moriaFromNi.value }
        val thirdMoria = moria("third")
        val moved = moria("varys").filter { (phthong, value) -> thirdMoria.getValue(phthong) != value }
        assertEquals(setOf(PhthongName.VOU), moved.keys.map { it.name }.toSet())
        moved.forEach { (phthong, value) -> assertEquals(phthong.label, thirdMoria.getValue(phthong) - 6, value) }
    }

    @Test
    fun `the hard chromatic's base sounds the diatonic Πα and only its Νη moves up to it`() {
        val pa = Phthong(PhthongName.PA)
        val ni = Phthong(PhthongName.NI)
        val diatonic = EightModeScaleDefinitions.DIATONIC.ladder(octaves = 3)
        val hard = EightModeScaleDefinitions.HARD_CHROMATIC.ladder(octaves = 3)
        assertEquals(12, diatonic.stepFor(pa)!!.moriaFromNi.value)
        assertEquals(diatonic.stepFor(pa), hard.stepFor(pa))
        assertEquals(8, hard.stepFor(ni)!!.moriaFromNi.value)
        // Every other scale keeps its Νη on the tuning's.
        listOf(
            EightModeScaleDefinitions.DIATONIC,
            EightModeScaleDefinitions.SOFT_CHROMATIC,
            EightModeScaleDefinitions.ENHARMONIC,
            EightModeScaleDefinitions.ENHARMONIC_VARYS,
        ).forEach { assertEquals("${it.genus}", 0, it.ladder(octaves = 3).stepFor(ni)!!.moriaFromNi.value) }
    }

    @Test
    fun `frequency reference is the tuning's ni for each scale`() {
        assertEquals(60, EightModeScaleDefinitions.DIATONIC.referenceMoriaFromBottom("Νη", octaves = 3))
        assertEquals(72, EightModeScaleDefinitions.SOFT_CHROMATIC.referenceMoriaFromBottom("Νη", octaves = 3))
        assertEquals(60, EightModeScaleDefinitions.HARD_CHROMATIC.referenceMoriaFromBottom("Νη", octaves = 3))
        assertEquals(72, EightModeScaleDefinitions.ENHARMONIC.referenceMoriaFromBottom("Νη", octaves = 3))
        assertEquals(72, EightModeScaleDefinitions.ENHARMONIC_VARYS.referenceMoriaFromBottom("Νη", octaves = 3))
    }

    private fun assertScale(
        modeId: String,
        expectedGenus: ModeScaleGenus,
        expectedBase: ModeScaleBase,
        expectedIntervals: List<Int>
    ) {
        val scale = EightModeScaleDefinitions.MODE_SCALES[modeId] ?: error("Missing mode $modeId")
        assertEquals(expectedGenus, scale.genus)
        assertEquals(expectedBase, scale.base)
        assertEquals(expectedIntervals, scale.intervals)
    }
}
