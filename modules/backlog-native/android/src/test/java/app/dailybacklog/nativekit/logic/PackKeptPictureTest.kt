package app.dailybacklog.nativekit.logic

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File

/** A pack file's picture that is already finished is not compressed a second time. */
class PackKeptPictureTest {
    @get:Rule
    val temporary = TemporaryFolder()

    private val root: File get() = temporary.root

    private fun save(
        bytes: ByteArray,
        fromPack: Boolean = true,
    ): ByteArray {
        val source = File(root, "source").apply { writeBytes(bytes) }
        val saved =
            PictureImport(root, WebpCodec()).save(source, PACK_FOLDER, "started", fromPack)
        return File(root, saved.file).readBytes()
    }

    private fun assertKept(bytes: ByteArray) = assertArrayEquals(bytes, save(bytes))

    private fun assertRewritten(
        bytes: ByteArray,
        fromPack: Boolean = true,
    ) = assertFalse(bytes.contentEquals(save(bytes, fromPack)))

    @Test
    fun aTrimmedWebpNoLargerThanAStoredOneIsKept() {
        assertKept(webp(1_000, 500))
        // Scaling down can leave a faint edge that no longer counts.
        assertKept(webp(20, 20, Box(2, 2, 16, 16)))
    }

    @Test
    fun anyOtherPictureIsTrimmedScaledAndWritten() {
        assertRewritten(webp(20, 20, Box(3, 0, 17, 20)))
        assertRewritten(webp(20, 20, Box(0, 0, 20, 17)))
        assertRewritten(webp(1_001, 500))
        assertRewritten(shape(20, 20, Box(0, 0, 20, 20)))
    }

    @Test
    fun aWebpThatCarriesNotesAboutItselfIsRewritten() {
        assertRewritten(webp(head = webpHead(0x08)))
        assertRewritten(webp(head = webpHead(0x04)))
        assertKept(webp(head = webpHead(0x10)))
    }

    @Test
    fun aChosenPictureIsAlwaysRewritten() {
        val bytes = webp(20, 20, Box(1, 1, 18, 18))

        assertRewritten(bytes, fromPack = false)
        assertEquals("started.webp", File(root, PACK_FOLDER).list()?.single())
    }
}
