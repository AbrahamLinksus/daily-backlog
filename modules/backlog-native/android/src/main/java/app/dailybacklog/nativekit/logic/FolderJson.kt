package app.dailybacklog.nativekit.logic

import org.json.JSONArray
import org.json.JSONObject

/** The answers about the backup folder, as versioned JSON text. */
object FolderJson {
    fun writeUsable(usable: Boolean): String = versioned().put("usable", usable).toString()

    fun writeListing(listing: FolderListing): String {
        val files = JSONArray()
        listing.files.forEach {
            files.put(JSONObject().put("name", it.name).put("uri", it.address))
        }
        return versioned().put("complete", listing.complete).put("files", files).toString()
    }

    fun writeMade(address: String): String = versioned().put("uri", address).toString()

    fun writeText(text: String): String = versioned().put("text", text).toString()

    private fun versioned() = JSONObject().put("version", PayloadVersion.CURRENT)
}
