package com.johnchourp.learnbyzantinemusic.modes.ui

import com.johnchourp.learnbyzantinemusic.modes.ModeLadders
import com.johnchourp.learnbyzantinemusic.music.Mode
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * ClickUp `869f4tpju`: *«TalkBack διαβάζει όνομα φθόγγου και μόρια, όχι “image”»*.
 *
 * The μόρια are the information the diagram exists to convey — a sighted reader takes them from the
 * cell heights. Without them a screen-reader user gets a list of names and none of the intervals,
 * which is the entire lesson.
 *
 * Distances are measured from the nearest base **below**, because that is how the interval is
 * taught: «Δι, 30 μόρια πάνω από τη βάση» places the φθόγγος inside its own octave, where a distance
 * from the bottom of a three-octave ladder would exceed 72 and mean little.
 */
class ScaleDiagramAccessibilityTest {

    @Test
    fun theBaseItselfReportsZeroAndEachStepAddsItsInterval() {
        // Ladder top → bottom: 4 φθόγγοι, 3 gaps. The base is the bottom one.
        val intervals = listOf(10, 8, 12)
        val result = moriaFromNearestBaseBelow(intervals, setOf(3))
        assertEquals(listOf(30, 20, 12, 0), result)
    }

    @Test
    fun aPhthongBelowEveryBaseIsMeasuredFromTheBaseAnOctaveUnderIt() {
        // The ladder repeats by octave: 10 μόρια under a base is 62 above the one an octave lower.
        val result = moriaFromNearestBaseBelow(listOf(10, 8, 12), setOf(0))
        assertEquals(listOf(0, 62, 54, 42), result)
    }

    @Test
    fun aPhthongAnOctaveOrMoreBelowEveryBaseHasNoDistanceRatherThanAWrongOne() {
        // No real ladder has one: a rung an octave under a base is itself a base.
        assertEquals(listOf(0, 32, null, null), moriaFromNearestBaseBelow(listOf(40, 32, 10), setOf(0)))
    }

    @Test
    fun eachOctaveIsMeasuredFromItsOwnBase() {
        // Two bases: everything resets at the lower one rather than accumulating across the ladder.
        val intervals = listOf(12, 10, 12, 10)
        val result = moriaFromNearestBaseBelow(intervals, setOf(2, 4))
        assertEquals(listOf(22, 10, 0, 10, 0), result)
    }

    @Test
    fun aLadderWithNoMarkedBaseReportsNothingRatherThanGuessing() {
        val result = moriaFromNearestBaseBelow(listOf(10, 8), emptySet())
        assertEquals(listOf(null, null, null), result)
    }

    @Test
    fun theResultAlwaysLinesUpWithTheLadderItDescribes() {
        // One entry per φθόγγος — a mismatch here would shift every spoken distance by one.
        listOf(listOf(10), listOf(10, 8, 12), listOf(6, 20, 4, 12, 6, 20, 4)).forEach { intervals ->
            assertEquals(
                intervals.size + 1,
                moriaFromNearestBaseBelow(intervals, setOf(intervals.size)).size,
            )
        }
    }

    @Test
    fun theLadderMarksThePhthongOfTheIsonInEveryOctave() {
        // Top → bottom. The ladder starts and ends on the φθόγγος its scale is built from, so a base that is
        // another one has a rung less.
        val expected = mapOf(
            Mode.FIRST to "Πα΄΄ Πα΄ Πα Πα,",
            Mode.SECOND to "Δι΄ Δι Δι,",
            Mode.THIRD to "Γα΄ Γα Γα,",
            Mode.FOURTH to "Δι΄ Δι Δι,",
            Mode.PLAGAL_FIRST to "Κε΄ Κε Κε,",
            Mode.PLAGAL_SECOND to "Πα΄΄ Πα΄ Πα Πα,",
            Mode.VARYS to "Γα΄ Γα Γα,",
            Mode.PLAGAL_FOURTH to "Νη΄΄ Νη΄ Νη",
        )
        val marked = Mode.entries.associateWith { mode ->
            val ladder = ModeLadders.ladder(mode, 0)
            baseIndices(mode, ladder).sorted().joinToString(" ") { ladder.steps[it].phthong.label }
        }
        assertEquals(expected, marked)
    }

    @Test
    fun realModeLaddersProduceSensibleSpokenDistances() {
        Mode.entries.forEach { mode ->
            val key = mode.key
            val steps = ModeLadders.ladder(mode, 0).steps
            val intervals = steps.zipWithNext { above, below -> (above.moriaFromNi - below.moriaFromNi).value }
            val tonic = baseIndices(mode, ModeLadders.ladder(mode, 0))
            val distances = moriaFromNearestBaseBelow(intervals, tonic)

            assertEquals("$key: one distance per φθόγγος", steps.size, distances.size)
            assertTrue("$key: the base must be marked", tonic.isNotEmpty())
            tonic.forEach { assertEquals("$key: a base is 0 from itself", 0, distances[it]) }

            // Inside one octave, so the number stays meaningful to a learner.
            distances.filterNotNull().forEach { moria ->
                assertTrue("$key: $moria μόρια is outside one octave", moria in 0..72)
            }
            // Every φθόγγος has one, and the same one in every octave.
            steps.indices.groupBy { steps[it].phthong.name }.forEach { (name, rungs) ->
                assertEquals("$key $name", 1, rungs.map { distances[it] }.toSet().size)
                assertTrue("$key $name", rungs.all { distances[it] != null })
            }
        }
    }
}
