package app.dailybacklog.nativekit.logic

import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject

/* Only the org.json calls that Android's own copy also has. */

internal fun JSONObject.stringOrNull(key: String): String? =
    if (isNull(key)) null else getString(key)

internal fun <T> JSONArray.mapObjects(transform: (JSONObject) -> T): List<T> =
    (0 until length()).map { transform(getJSONObject(it)) }

internal fun JSONArray.strings(): List<String> = (0 until length()).map { getString(it) }

/** A list of ids kept as one database value. */
internal fun writeIds(ids: List<String>): String = JSONArray(ids).toString()

/** An unreadable value reads as empty: the list only serves to cancel leftovers. */
internal fun readIds(text: String): Set<String> =
    try {
        JSONArray(text).strings().toSet()
    } catch (_: JSONException) {
        emptySet()
    }

/** Turns every way of reading bad input into a [PayloadException]. */
internal fun <T> reading(work: () -> T): T =
    try {
        work()
    } catch (error: JSONException) {
        throw PayloadException("malformed payload", error)
    } catch (error: java.time.DateTimeException) {
        throw PayloadException("malformed time", error)
    }

internal fun JSONObject.requireVersion() {
    val version = getInt("version")
    if (!PayloadVersion.isSupported(version)) {
        throw PayloadException("unknown payload version $version")
    }
}
