package app.dailybacklog.nativekit.logic

import org.json.JSONObject
import java.time.LocalDate
import java.time.LocalTime

/** The arguments of `SystemDialogs.pickDate`; either may be left open. */
data class DateRequest(
    val start: LocalDate?,
    val min: LocalDate?,
)

/** `SystemDialogs` arguments and answers, as versioned JSON text. */
object PickerJson {
    fun readDate(text: String): DateRequest =
        reading {
            val json = JSONObject(text)
            json.requireVersion()
            DateRequest(
                start = json.stringOrNull("start")?.let(LocalDate::parse),
                min = json.stringOrNull("min")?.let(LocalDate::parse),
            )
        }

    /** The time the dialog is to open on, or null for the time now. */
    fun readTime(text: String): LocalTime? =
        reading {
            val json = JSONObject(text)
            json.requireVersion()
            json.stringOrNull("start")?.let(LocalTime::parse)
        }

    /** [value] is the chosen day or time, null when nothing was chosen. */
    fun writeChoice(value: String?): String =
        JSONObject()
            .put("version", PayloadVersion.CURRENT)
            .put("value", value ?: JSONObject.NULL)
            .toString()
}
