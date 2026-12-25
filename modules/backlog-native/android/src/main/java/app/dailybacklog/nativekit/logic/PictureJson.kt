package app.dailybacklog.nativekit.logic

import org.json.JSONArray
import org.json.JSONObject

/** The answers of `PictureTools`, and the manifest it is given, as versioned JSON text. */
object PictureJson {
    fun writeReport(report: PictureReport): String =
        versioned()
            .put("cutOff", report.cutOff)
            .put("seeThrough", report.seeThrough)
            .put("animated", report.animated)
            .toString()

    fun writeSaved(picture: SavedPicture): String = fill(versioned(), picture).toString()

    fun writeIncluded(names: List<String>): String =
        versioned().put("names", JSONArray(names)).toString()

    fun writePack(pack: ImportedPack): String {
        val pictures = JSONObject()
        pack.pictures.forEach { (state, it) ->
            pictures.put(state.wire, fill(JSONObject(), it.picture).put("mirror", it.mirror))
        }
        val sounds = JSONObject()
        pack.sounds.forEach { (state, it) ->
            val sound =
                JSONObject()
                    .put("file", it.file)
                    .put("hash", it.hash)
                    .put("type", it.type.wire)
                    .put("bytes", it.bytes)
                    .put("durationMs", it.durationMs)
            sounds.put(state.wire, sound)
        }
        return versioned()
            .put("name", pack.name)
            .put("pictures", pictures)
            .put("sounds", sounds)
            .put("soundsDropped", pack.soundsDropped)
            .toString()
    }

    fun readManifest(text: String): PackManifest =
        reading {
            val json = JSONObject(text)
            json.requireVersion()
            val pictures =
                byState(json.getJSONObject("pictures")) {
                    ManifestPicture(it.getString("file"), it.getBoolean("mirror"))
                }
            val sounds = byState(json.getJSONObject("sounds")) { it.getString("file") }
            PackManifest(json.getString("name"), pictures, sounds)
        }

    private fun <T> byState(
        json: JSONObject,
        read: (JSONObject) -> T,
    ): Map<CharacterState, T> =
        CharacterState.entries
            .filter { json.has(it.wire) }
            .associateWith { read(json.getJSONObject(it.wire)) }

    private fun versioned() = JSONObject().put("version", PayloadVersion.CURRENT)

    private fun fill(
        json: JSONObject,
        picture: SavedPicture,
    ): JSONObject =
        json
            .put("file", picture.file)
            .put("stillFile", picture.stillFile)
            .put("width", picture.width)
            .put("height", picture.height)
            .put("animated", picture.animated)
}
