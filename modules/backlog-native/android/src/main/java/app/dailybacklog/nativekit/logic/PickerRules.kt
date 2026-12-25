package app.dailybacklog.nativekit.logic

import java.time.LocalDate
import java.time.ZoneId
import java.util.Locale

/**
 * What the date and time dialogs show and give back (docs/LLD.md section 13.1). Days are calendar
 * days of the phone and never pass through a moment in another time zone.
 */
object PickerRules {
    /** The day the dialog opens on: [start], else [today], and never before [min]. */
    fun openingDay(
        start: LocalDate?,
        min: LocalDate?,
        today: LocalDate,
    ): LocalDate {
        val wanted = start ?: today
        return if (min != null && wanted.isBefore(min)) min else wanted
    }

    /**
     * The first moment of [day] in [zone], which is what Android's date picker takes as its
     * earliest date. On a day whose midnight the clock skips, it is the first time there is.
     */
    fun firstMoment(
        day: LocalDate,
        zone: ZoneId,
    ): Long = day.atStartOfDay(zone).toInstant().toEpochMilli()

    /**
     * `YYYY-MM-DD` from Android's date picker, whose months count from 0. Null, nothing chosen,
     * for a day before [min], should a phone's picker offer one all the same.
     */
    fun chosenDay(
        year: Int,
        monthFromZero: Int,
        date: Int,
        min: LocalDate?,
    ): String? {
        val day = LocalDate.of(year, monthFromZero + 1, date)
        return if (min != null && day.isBefore(min)) null else day.toString()
    }

    /** `HH:MM` on the 24 hour clock, whichever clock the dialog showed. */
    fun clockText(
        hour: Int,
        minute: Int,
    ): String = String.format(Locale.ROOT, "%02d:%02d", hour, minute)
}
