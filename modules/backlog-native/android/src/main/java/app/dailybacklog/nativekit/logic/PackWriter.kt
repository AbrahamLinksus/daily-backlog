package app.dailybacklog.nativekit.logic

import org.json.JSONObject
import java.io.File
import java.io.FilterOutputStream
import java.io.IOException
import java.io.OutputStream
import java.util.Base64

/**
 * Writes a pack file (docs/LLD.md section 8.2), as a stream. Only a pack's own pictures and
 * sounds are read, and a file the import would refuse for its size or emptiness is not made.
 */
internal class PackWriter(
    private val root: File,
    private val maxBytes: Long,
) {
    fun write(
        manifest: PackManifest,
        target: File,
    ) {
        val states =
            CharacterState.entries.filter { it in manifest.pictures || it in manifest.sounds }
        if (states.isEmpty()) throw IOException("empty pack")
        Limited(target.outputStream().buffered(), maxBytes).use { output ->
            output.text("{\"format\":1,\"name\":${JSONObject.quote(manifest.name)},\"states\":{")
            states.forEachIndexed { index, state ->
                if (index > 0) output.text(",")
                output.text("\"${state.wire}\":{")
                state(output, manifest.pictures[state], manifest.sounds[state])
                output.text("}")
            }
            output.text("}}")
        }
    }

    private fun state(
        output: OutputStream,
        picture: ManifestPicture?,
        sound: String?,
    ) {
        if (picture != null) {
            val type = PictureImport.mimeType(picture.file) ?: throw IOException("not a picture")
            dataUrl(output, "image", type, picture.file)
            output.text(",\"mirror\":${picture.mirror}")
        }
        if (sound != null) {
            val type = SoundFolder.typeOf(sound)?.mimeType ?: throw IOException("not a sound")
            if (picture != null) output.text(",")
            dataUrl(output, "sound", type, sound)
        }
    }

    private fun dataUrl(
        output: OutputStream,
        key: String,
        type: String,
        path: String,
    ) {
        output.text("\"$key\":\"data:$type;base64,")
        // Closing the encoder writes its last characters; the pack file stays open.
        val encoder = Base64.getEncoder().wrap(Unclosed(output))
        encoder.use { File(root, path).inputStream().use { input -> input.copyTo(it) } }
        output.text("\"")
    }

    private fun OutputStream.text(text: String) = write(text.toByteArray(Charsets.UTF_8))
}

private class Unclosed(
    private val output: OutputStream,
) : FilterOutputStream(output) {
    override fun write(
        buffer: ByteArray,
        from: Int,
        length: Int,
    ) = output.write(buffer, from, length)

    override fun close() = flush()
}

/** Fails as soon as more than [maxBytes] are written. */
private class Limited(
    private val output: OutputStream,
    private val maxBytes: Long,
) : FilterOutputStream(output) {
    private var written = 0L

    override fun write(byte: Int) {
        count(1)
        output.write(byte)
    }

    override fun write(
        buffer: ByteArray,
        from: Int,
        length: Int,
    ) {
        count(length)
        output.write(buffer, from, length)
    }

    private fun count(length: Int) {
        written += length
        if (written > maxBytes) throw IOException("pack too large")
    }
}
