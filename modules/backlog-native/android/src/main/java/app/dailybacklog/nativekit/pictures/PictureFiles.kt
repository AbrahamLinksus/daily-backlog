package app.dailybacklog.nativekit.pictures

import android.content.Context
import android.net.Uri
import android.util.Log
import app.dailybacklog.nativekit.logic.ImportedPack
import app.dailybacklog.nativekit.logic.MAX_EMPTY_READS
import app.dailybacklog.nativekit.logic.PackImport
import app.dailybacklog.nativekit.logic.PackReader
import app.dailybacklog.nativekit.logic.PictureImport
import app.dailybacklog.nativekit.logic.PictureRejectedException
import app.dailybacklog.nativekit.logic.PictureReport
import app.dailybacklog.nativekit.logic.SavedPicture
import app.dailybacklog.nativekit.logic.SoundImport
import app.dailybacklog.nativekit.logic.StagedPacks
import app.dailybacklog.nativekit.logic.thenClose
import app.dailybacklog.nativekit.sounds.SoundDecoder
import java.io.File
import java.io.IOException
import java.io.InputStream
import java.io.OutputStream

private const val TAG = "BacklogNative"
private const val INCLUDED = "included-packs"
private const val PACK_END = ".pack.json"

/** The pack files put into the app at build time (docs/LLD.md section 11.2). */
internal interface IncludedPacks {
    fun names(): List<String>

    fun open(name: String): InputStream
}

/** `PictureTools` on the files the owner picked, or that came with the app. */
internal class PictureFiles(
    private val chosen: (String) -> InputStream,
    private val included: IncludedPacks,
    private val pictures: PictureImport,
    private val packs: PackImport,
    private val scratch: File,
) {
    fun inspect(uri: String): PictureReport = copied(uri) { pictures.inspect(it) }

    fun save(
        uri: String,
        folder: String,
        name: String,
    ): SavedPicture = copied(uri) { pictures.save(it, folder, name) }

    /** [uri] is a chosen file, or one of the names of [includedPacks]. */
    fun importPack(
        uri: String,
        folder: String,
    ): ImportedPack {
        StagedPacks.clearLeftovers(scratch)
        return packs.import(folder) {
            if (uri in includedPacks()) included.open(uri) else chosen(uri)
        }
    }

    fun includedPacks(): List<String> = included.names().filter { it.endsWith(PACK_END) }.sorted()

    /** A picture is decoded more than once, so it is first copied to a file of our own. */
    private fun <T> copied(
        uri: String,
        use: (File) -> T,
    ): T {
        val copy = File.createTempFile("picture-", ".tmp", scratch)
        try {
            copy.outputStream().use { copy(uri, it) }
            return use(copy)
        } finally {
            copy.delete()
        }
    }

    private fun copy(
        uri: String,
        output: OutputStream,
    ) {
        val input = reading { chosen(uri) }
        input.thenClose { drain(it, output) }
    }

    private fun drain(
        input: InputStream,
        output: OutputStream,
    ) {
        val buffer = ByteArray(DEFAULT_BUFFER_SIZE)
        var total = 0L
        var empty = 0
        while (true) {
            val count = reading { input.read(buffer) }
            if (count < 0) return
            empty = if (count == 0) empty + 1 else 0
            if (empty >= MAX_EMPTY_READS) throw PictureRejectedException("file not readable")
            total += count
            if (total > PackReader.MAX_BYTES) throw PictureRejectedException("file too large")
            output.write(buffer, 0, count)
        }
    }

    /** Whatever the app serving the file throws, the picture cannot be used. */
    private fun <T> reading(work: () -> T): T =
        try {
            work()
        } catch (_: IOException) {
            throw PictureRejectedException("file not readable")
        } catch (_: RuntimeException) {
            throw PictureRejectedException("file not readable")
        }

    companion object {
        fun of(context: Context): PictureFiles {
            val app = context.applicationContext
            val note: (String) -> Unit = { Log.w(TAG, it) }
            val pictures = PictureImport(app.filesDir, AndroidPictureCodec)
            val sounds = SoundImport(app.filesDir, note = note, decodedMs = SoundDecoder::lengthMs)
            return PictureFiles(
                chosen = {
                    app.contentResolver.openInputStream(Uri.parse(it)) ?: throw IOException()
                },
                included = AssetPacks(app),
                pictures = pictures,
                packs = PackImport(app.filesDir, pictures, sounds, note = note),
                scratch = app.cacheDir,
            )
        }
    }
}

private class AssetPacks(
    private val context: Context,
) : IncludedPacks {
    override fun names(): List<String> = context.assets.list(INCLUDED).orEmpty().toList()

    override fun open(name: String): InputStream = context.assets.open("$INCLUDED/$name")
}
