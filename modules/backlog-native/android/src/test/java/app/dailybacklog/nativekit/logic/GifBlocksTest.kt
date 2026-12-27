package app.dailybacklog.nativekit.logic

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.IOException
import java.io.InputStream

/** The GIFs of real tools: colour tables of every size and extension blocks. */
class GifBlocksTest {
    @get:Rule
    val temporary = TemporaryFolder()

    private val root: File get() = temporary.root

    private fun file(bytes: ByteArray) = temporary.newFile().apply { writeBytes(bytes) }

    /** A decoder that reads a plain shape from any file, as Android reads a GIF's first frame. */
    private val codec =
        object : PictureCodec {
            override fun bounds(file: File) = PictureSize(20, 20)

            override fun decode(
                file: File,
                sample: Int,
            ) = MadeUpCodec().decode(this@GifBlocksTest.file(shape()), sample)
        }

    private val pictures by lazy { PictureImport(File(root, "files"), codec) }

    private fun table(flags: Int) =
        if (flags and 0x80 == 0) ByteArray(0) else ByteArray(3 * (2 shl (flags and 7)))

    private fun extension(
        label: Int,
        vararg blocks: ByteArray,
    ): ByteArray {
        val bytes = ByteArrayOutputStream()
        bytes.write(0x21)
        bytes.write(label)
        blocks.forEach {
            bytes.write(it.size)
            bytes.write(it)
        }
        bytes.write(0)
        return bytes.toByteArray()
    }

    private val control = extension(0xF9, ByteArray(4))
    private val loop = extension(0xFF, "NETSCAPE2.0".toByteArray(), byteArrayOf(1, 0, 0))
    private val comment = extension(0xFE, ByteArray(255), ByteArray(3))

    private fun head(flags: Int) =
        "GIF89a".toByteArray() + byteArrayOf(1, 0, 1, 0, flags.toByte(), 0, 0) + table(flags)

    private fun frame(flags: Int) =
        byteArrayOf(0x2C, 0, 0, 0, 0, 1, 0, 1, 0, flags.toByte()) + table(flags) +
            byteArrayOf(2, 2, 0x4C, 0x01, 0)

    private fun gif(
        frames: Int,
        global: Int = 0,
        local: Int = 0,
    ): ByteArray {
        var bytes = head(global) + loop + comment
        repeat(frames) { bytes += control + frame(local) }
        return bytes + byteArrayOf(0x3B)
    }

    private fun animated(bytes: ByteArray) = pictures.inspect(file(bytes)).animated

    private fun assertRefused(bytes: ByteArray) {
        assertThrows(PictureRejectedException::class.java) { pictures.inspect(file(bytes)) }
    }

    @Test
    fun aGifWithAFullGlobalColourTableIsTaken() {
        assertEquals(false, animated(gif(1, global = 0xF7)))
        assertEquals(true, animated(gif(3, global = 0xF7)))
    }

    @Test
    fun aGifWithFullLocalColourTablesIsTaken() {
        assertEquals(false, animated(gif(1, local = 0x87)))
        assertEquals(true, animated(gif(3, local = 0x87)))
    }

    @Test
    fun aColourTableOfEverySizeIsPassedOver() {
        (0x80..0x87).forEach {
            assertEquals(true, animated(gif(2, global = it)))
            assertEquals(true, animated(gif(2, local = it)))
        }
    }

    @Test
    fun aGifCutInsideAColourTableIsRefused() {
        assertRefused(head(0xF7).let { it.copyOf(it.size - 1) })
        val second = frame(0x87)
        assertRefused(head(0) + frame(0) + second.copyOf(second.size - 6))
    }

    @Test
    fun aGifThatEndsAfterTheNoteForAFrameThatNeverComesIsRefused() {
        assertRefused(head(0) + frame(0) + control)
    }

    @Test
    fun aGifThatLacksOnlyItsEndMarkIsTaken() {
        assertEquals(false, animated(head(0) + control + frame(0)))
        assertEquals(true, animated(head(0) + frame(0) + frame(0) + comment))
    }

    @Test
    fun aFileThatCannotBeWalkedIsNotWholeAndThrowsNothing() {
        listOf(IOException("made up"), IndexOutOfBoundsException("made up")).forEach { thrown ->
            val broken =
                object : InputStream() {
                    override fun read(): Int = throw thrown
                }

            assertEquals(true, GifBlocks.read(broken).cutShort)
        }
    }

    @Test
    fun aPackWithSuchGifsIsImported() {
        fun state(bytes: ByteArray) = JSONObject().put("image", dataUrl(bytes, "image/gif"))
        val states =
            JSONObject()
                .put("started", state(gif(1, global = 0xF7)))
                .put("all_done", state(gif(3, global = 0xF7, local = 0x87)))
        val text = JSONObject().put("format", 1).put("name", "Shapes").put("states", states)
        val packs = PackImport(File(root, "files"), pictures, SoundImport(File(root, "files")) { 900L })

        val pack = packs.import(PACK_FOLDER) { text.toString().byteInputStream() }

        assertEquals(false, pack.pictures.getValue(CharacterState.STARTED).picture.animated)
        assertEquals(true, pack.pictures.getValue(CharacterState.ALL_DONE).picture.animated)
    }
}
