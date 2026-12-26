package app.dailybacklog.nativekit.logic

import org.json.JSONObject

/** The sounds of a publish, `SoundTools` arguments and its answers, as versioned JSON text. */
object SoundJson {
    /** Null if nothing usable was published. A broken entry only loses that state its sound. */
    fun readSettings(text: String?): SoundSettings? =
        try {
            text?.let(::settings)
        } catch (_: PayloadException) {
            null
        }

    /** The `Sound` of `SoundTools.play`, with the payload version. */
    fun readSound(text: String): Sound =
        reading {
            val json = JSONObject(text)
            json.requireVersion()
            sound(json)
        }

    fun writeImport(result: SoundImportResult): String {
        val json = JSONObject().put("version", PayloadVersion.CURRENT)
        when (result) {
            is SoundImportResult.Refused -> json.put("problem", result.problem.wire)
            is SoundImportResult.Saved ->
                json
                    .put("file", result.file)
                    .put("hash", result.hash)
                    .put("type", result.type.wire)
                    .put("bytes", result.bytes)
                    .put("durationMs", result.durationMs)
        }
        return json.toString()
    }

    fun writePlayed(muted: Boolean): String =
        JSONObject().put("version", PayloadVersion.CURRENT).put("muted", muted).toString()

    fun writeStopped(playing: Boolean): String =
        JSONObject().put("version", PayloadVersion.CURRENT).put("playing", playing).toString()

    private fun settings(text: String): SoundSettings =
        reading {
            val json = JSONObject(text)
            val byState = json.getJSONObject("byState")
            val sounds =
                CharacterState.entries
                    .filterNot { byState.isNull(it.wire) }
                    .mapNotNull { state -> entry(byState, state)?.let { state to it } }
            SoundSettings(json.getBoolean("on"), sounds.toMap())
        }

    private fun entry(
        byState: JSONObject,
        state: CharacterState,
    ): Sound? =
        try {
            reading { sound(byState.getJSONObject(state.wire)) }
        } catch (_: PayloadException) {
            null
        }

    private fun sound(json: JSONObject): Sound =
        when (json.getString("kind")) {
            "crew" -> Sound.Crew(byWire(json.getString("name")))
            "file" ->
                SoundFolder.stored(json.getString("path"), json.getString("hash"))
                    ?: throw PayloadException("not a stored sound")
            else -> throw PayloadException("unknown sound kind")
        }
}
