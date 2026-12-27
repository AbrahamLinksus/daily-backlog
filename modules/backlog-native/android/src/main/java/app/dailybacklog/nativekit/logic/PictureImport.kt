package app.dailybacklog.nativekit.logic

import java.io.File
import java.io.IOException

/** A picture that cannot be used. The reason never holds anything read from the file. */
class PictureRejectedException(
    reason: String,
) : Exception(reason)

data class PictureReport(
    val cutOff: Boolean,
    val seeThrough: Boolean,
    val animated: Boolean,
)

/** Paths are relative to the app's private folder. A still picture is its own [stillFile]. */
data class SavedPicture(
    val file: String,
    val stillFile: String,
    val width: Int,
    val height: Int,
    val animated: Boolean,
)

/** How far trimming may still cut a finished picture: scaling can leave a faint edge. */
private const val FAINT_EDGE = 2

/** A decoded picture, upright. */
interface Raster {
    val width: Int
    val height: Int

    /** Fills [row] with the ARGB pixels of line [y]. */
    fun readRow(
        y: Int,
        row: IntArray,
    )

    /** Writes [box], scaled to [size], as WebP with transparency. */
    fun writeWebp(
        box: Box,
        size: PictureSize,
        target: File,
    )

    fun release() {}
}

/** The platform's picture reading; Android's in the app, a made-up one in tests. */
interface PictureCodec {
    /** The size the file states, without decoding it; null if it is not a picture. */
    fun bounds(file: File): PictureSize?

    /** Decoded at one [sample]th of the size; null if it cannot be. */
    fun decode(
        file: File,
        sample: Int,
    ): Raster?
}

private class Checked(
    val kind: PictureKind,
    val size: PictureSize,
    val animated: Boolean,
)

/**
 * `inspect` and `save` of docs/LLD.md section 13.2. The file is untrusted: its size is checked
 * before it is decoded, and a half written result is removed.
 */
class PictureImport(
    private val root: File,
    private val codec: PictureCodec,
) {
    fun inspect(source: File): PictureReport {
        val checked = check(source)
        return decoded(source, checked) { _, scan ->
            if (scan.box == null) throw PictureRejectedException("empty picture")
            PictureReport(scan.cutOff, scan.seeThrough, checked.animated)
        }
    }

    /**
     * Stores [source] as [name] in [folder], `packs/<packId>`. A still picture is trimmed and
     * scaled. An animated one is kept as it is, with its first frame beside it, not trimmed, so
     * that both have the same frame.
     *
     * A still WebP [fromPack] that is already finished is kept as it is: compressing it again
     * would lose a little each time a pack is saved and imported.
     */
    fun save(
        source: File,
        folder: String,
        name: String,
        fromPack: Boolean = false,
    ): SavedPicture {
        require(isPackFolder(folder) && NAME.matches(name)) { "not a place for a picture" }
        val checked = check(source)
        return decoded(source, checked) { raster, scan ->
            val box = scan.box ?: throw PictureRejectedException("empty picture")
            if (checked.animated) {
                keepAnimated(source, checked, raster, "$folder/$name")
            } else if (fromPack && isFinished(source, checked, raster, box)) {
                val size = checked.size
                still("$folder/$name.webp", size) { source.copyTo(it, overwrite = true) }
            } else {
                val size = PictureRules.scaled(box.width, box.height)
                still("$folder/$name.webp", size) { raster.writeWebp(box, size, it) }
            }
        }
    }

    private fun still(
        file: String,
        size: PictureSize,
        fill: (File) -> Unit,
    ): SavedPicture {
        write(NewFile(File(root, file)) { fill(it) })
        return SavedPicture(file, file, size.width, size.height, false)
    }

    /** As [save] would write it, with nothing in it but the picture. */
    private fun isFinished(
        source: File,
        checked: Checked,
        raster: Raster,
        box: Box,
    ): Boolean {
        val size = checked.size
        val asStored =
            checked.kind == PictureKind.WEBP &&
                PictureRules.scaled(size.width, size.height) == size &&
                PictureSize(raster.width, raster.height) == size
        val margins =
            listOf(
                box.left,
                box.top,
                raster.width - box.left - box.width,
                raster.height - box.top - box.height,
            )
        return asStored && margins.all { it <= FAINT_EDGE } && WebpFile.isPlain(source)
    }

    /** Both files or neither: see [FileSwap]. */
    private fun keepAnimated(
        source: File,
        checked: Checked,
        raster: Raster,
        path: String,
    ): SavedPicture {
        val file = "$path.${checked.kind.extension}"
        val still = "${path}_still.webp"
        val whole = Box(0, 0, raster.width, raster.height)
        val scaled = PictureRules.scaled(whole.width, whole.height)
        write(
            NewFile(File(root, still)) { raster.writeWebp(whole, scaled, it) },
            NewFile(File(root, file)) { source.copyTo(it, overwrite = true) },
        )
        return SavedPicture(file, still, checked.size.width, checked.size.height, true)
    }

    private fun check(source: File): Checked {
        val kind = PictureRules.kindOf(source) ?: throw PictureRejectedException("not a picture")
        val size = codec.bounds(source) ?: throw PictureRejectedException("not a picture")
        val layout = PictureRules.layoutOf(source, kind)
        val animated = layout.animated
        if (!PictureRules.isAllowed(size, animated)) throw PictureRejectedException("too large")
        if (layout.cutShort) throw PictureRejectedException("damaged picture")
        return Checked(kind, size, animated)
    }

    private fun <T> decoded(
        source: File,
        checked: Checked,
        use: (Raster, AlphaScan) -> T,
    ): T {
        val raster =
            codec.decode(source, PictureRules.sampleFor(checked.size))
                ?: throw PictureRejectedException("damaged picture")
        return try {
            use(raster, PictureRules.scan(raster))
        } finally {
            raster.release()
        }
    }

    private fun write(vararg files: NewFile) {
        val folder = files.first().target.parentFile ?: throw IOException("no pack folder")
        FileSwap.replace(folder, files.toList())
    }

    companion object {
        private val FOLDER =
            Regex("packs/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}")
        private val NAME = Regex("[A-Za-z0-9_-]{1,64}")

        fun isPackFolder(path: String): Boolean = FOLDER.matches(path)

        /** Null unless [path] is a picture stored in a pack's folder. */
        fun mimeType(path: String): String? {
            val folder = path.substringBeforeLast('/', "")
            val file = path.substringAfterLast('/')
            if (!isPackFolder(folder) || !NAME.matches(file.substringBeforeLast('.'))) return null
            val kind = PictureKind.entries.find { it.extension == file.substringAfterLast('.', "") }
            return kind?.let { "image/${it.name.lowercase()}" }
        }
    }
}
