package app.dailybacklog.nativekit.logic

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Test
import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId

class PickerRulesTest {
    private val today = LocalDate.parse("2026-12-25")

    @Test
    fun openingDayWithoutAStartIsToday() {
        assertEquals(today, PickerRules.openingDay(null, null, today))
    }

    @Test
    fun openingDayBeforeTheMinimumIsTheMinimum() {
        val min = LocalDate.parse("2027-01-04")

        assertEquals(min, PickerRules.openingDay(today, min, today))
        assertEquals(min, PickerRules.openingDay(null, min, today))
        assertEquals(min.plusDays(1), PickerRules.openingDay(min.plusDays(1), min, today))
    }

    /** Far from UTC both ways, and days whose midnight or whole date the clock skips. */
    @Test
    fun firstMomentFallsOnThatDayInThatZone() {
        val cases =
            listOf(
                "Pacific/Kiritimati" to "2026-12-25",
                "Pacific/Pago_Pago" to "2026-12-25",
                "Europe/London" to "2027-03-28",
                "Europe/London" to "2027-10-31",
                "America/Santiago" to "2026-09-06",
                "America/Havana" to "2027-03-14",
            )

        for ((name, text) in cases) {
            val zone = ZoneId.of(name)
            val day = LocalDate.parse(text)
            val moment = Instant.ofEpochMilli(PickerRules.firstMoment(day, zone))

            assertEquals(name, day, moment.atZone(zone).toLocalDate())
            assertEquals(name, day.minusDays(1), moment.minusMillis(1).atZone(zone).toLocalDate())
        }
    }

    @Test
    fun chosenDayCountsMonthsFromZero() {
        assertEquals("2027-01-05", PickerRules.chosenDay(2027, 0, 5, null))
        assertEquals("2026-12-31", PickerRules.chosenDay(2026, 11, 31, null))
    }

    @Test
    fun aChosenDayBeforeTheMinimumIsNothingChosen() {
        assertNull(PickerRules.chosenDay(2026, 11, 24, today))
        assertEquals("2026-12-25", PickerRules.chosenDay(2026, 11, 25, today))
        assertEquals("2026-12-26", PickerRules.chosenDay(2026, 11, 26, today))
    }

    @Test
    fun chosenTimeHasTwoDigitsEach() {
        assertEquals("00:05", PickerRules.clockText(0, 5))
        assertEquals("23:59", PickerRules.clockText(23, 59))
    }

    @Test
    fun requestsAreReadWithOpenValuesAsNull() {
        val date = PickerJson.readDate("""{"version":1,"start":null,"min":"2026-12-25"}""")

        assertEquals(DateRequest(null, today), date)
        assertNull(PickerJson.readTime("""{"version":1,"start":null}"""))
        assertEquals(
            LocalTime.of(17, 30),
            PickerJson.readTime("""{"version":1,"start":"17:30"}"""),
        )
    }

    @Test
    fun aRequestThatCannotBeReadIsRefused() {
        assertThrows(PayloadException::class.java) {
            PickerJson.readDate("""{"version":1,"start":"2027-02-30","min":null}""")
        }
        assertThrows(PayloadException::class.java) {
            PickerJson.readTime("""{"version":2,"start":null}""")
        }
    }

    @Test
    fun aCancelledChoiceIsWrittenAsNull() {
        assertEquals(true, org.json.JSONObject(PickerJson.writeChoice(null)).isNull("value"))
    }
}
