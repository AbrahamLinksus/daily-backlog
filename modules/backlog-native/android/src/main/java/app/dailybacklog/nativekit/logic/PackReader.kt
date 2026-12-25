package app.dailybacklog.nativekit.logic

import java.io.File
import java.io.InputStream

private const val MAX_NAME_BYTES = 4_096
private const val MAX_NAME = 30
private val IMAGE_TYPES = setOf("image/png", "image/webp", "image/jpeg", "image/gif")

/** What a pack file holds for one state, decoded but not yet checked. */
internal class StagedState {
    var image: File? = null
    var mirror = false
    var sound: File? = null
    var badSound = false
}

internal class StagedPack(
    val name: String,
    val states: Map<CharacterState, StagedState>,
)

/**
 * Reads a pack file (docs/LLD.md section 8.2) into [staging], as a stream. The files there are
 * named after our own state names: nothing in the pack file names anything.
 */
internal class PackReader(
    private val staging: File,
    private val maxBytes: Long = MAX_BYTES,
) {
    private val states = mutableMapOf<CharacterState, StagedState>()
    private val seen = mutableSetOf<String>()
    private var format: Double? = null
    private var name: String? = null

    fun read(input: InputStream): StagedPack {
        val json = JsonStream(input, maxBytes)
        json.skipByteOrderMark()
        json.readObject { key -> member(json, key) }
        json.requireEnd()
        if (format != 1.0) refuse("unknown format")
        val trimmed = trimName(name.orEmpty())
        if (trimmed.isEmpty()) refuse("no name")
        return StagedPack(trimmed, states)
    }

    private fun member(
        json: JsonStream,
        key: String,
    ) {
        when (key) {
            "format" -> once(key).also { format = json.readNumber() }
            "name" -> once(key).also { name = json.readText(MAX_NAME_BYTES) }
            "states" -> once(key).also { json.readObject { state(json, it) } }
            else -> json.skip()
        }
    }

    /** States this app does not know are read over. */
    private fun state(
        json: JsonStream,
        key: String,
    ) {
        val state = CharacterState.entries.find { it.wire == key } ?: return json.skip()
        once("state $key")
        val staged = StagedState().also { states[state] = it }
        json.readObject { field ->
            when (field) {
                "image" -> once("$key image").also { image(json, state, staged) }
                "mirror" -> once("$key mirror").also { staged.mirror = json.readFlag() }
                "sound" -> once("$key sound").also { sound(json, state, staged) }
                else -> json.skip()
            }
        }
    }

    /** A bad picture refuses the whole pack. */
    private fun image(
        json: JsonStream,
        state: CharacterState,
        staged: StagedState,
    ) {
        if (json.tryNull()) return
        val target = File(staging, "${state.wire}.image")
        DataUrl(target, maxBytes, IMAGE_TYPES::contains).use { url ->
            json.readString(url)
            if (!url.finish()) refuse("bad picture")
        }
        staged.image = target
    }

    /** A bad sound is only counted. */
    private fun sound(
        json: JsonStream,
        state: CharacterState,
        staged: StagedState,
    ) {
        if (json.tryNull()) return
        if (json.token() != '"'.code) {
            json.skip()
            staged.badSound = true
            return
        }
        val target = File(staging, "${state.wire}.sound")
        DataUrl(target, SoundImport.MAX_BYTES, { it.startsWith("audio/") }).use { url ->
            json.readString(url)
            if (url.finish()) staged.sound = target else staged.badSound = true
        }
    }

    /** A key that comes twice would leave it open which one counts. */
    private fun once(key: String) {
        if (!seen.add(key)) refuse("repeated key")
    }

    private fun trimName(text: String): String {
        val clean = text.map { if (it.isISOControl()) ' ' else it }.joinToString("").trim()
        if (clean.length <= MAX_NAME) return clean
        val cut = if (clean[MAX_NAME - 1].isHighSurrogate()) MAX_NAME - 1 else MAX_NAME
        return clean.take(cut).trimEnd()
    }

    private fun refuse(reason: String): Nothing = throw PackRefusedException(reason)

    companion object {
        const val MAX_BYTES = 40_000_000L
    }
}
