package app.dailybacklog.nativekit.logic

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertThrows
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File

/** The most the widget and notifications read of a picture. */
private const val LIMIT = 4 * 1024 * 1024

/** A pack file's picture that is already finished is not compressed a second time. */
class PackKeptPictureTest {
    @get:Rule
    val temporary = TemporaryFolder()

    private val root: File get() = temporary.root

    /** A chunk after the picture, so that a cut file still decodes. */
    private val profile = chunk("ICCP", ByteArray(6))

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

    /** A WebP of exactly [size] bytes, which must be even. */
    private fun sized(size: Int): ByteArray {
        val rest = size - riff(picture()).size - 8
        return riff(picture(), chunk("ICCP", ByteArray(rest)))
    }

    /** [bytes] without its last [count], with a RIFF length that matches what is left. */
    private fun cut(
        bytes: ByteArray,
        count: Int,
    ): ByteArray {
        val left = bytes.copyOf(bytes.size - count)
        le32(left.size - 8L).copyInto(left, 4)
        return left
    }

    @Test
    fun aTrimmedWebpNoLargerThanAStoredOneIsKept() {
        assertKept(webp(1_000, 500))
        // Scaling down can leave a faint edge that no longer counts.
        assertKept(webp(20, 20, Box(2, 2, 16, 16)))
    }

    @Test
    fun everyKindOfChunkAStillPictureNeedsIsKept() {
        val alpha = chunk("ALPH", ByteArray(3))
        val lossy = chunk("VP8 ", ByteArray(5))

        assertKept(riff(vp8x(0x30), profile, alpha, lossy, picture()))
    }

    @Test
    fun anyOtherPictureIsTrimmedScaledAndWritten() {
        assertRewritten(webp(20, 20, Box(3, 0, 17, 20)))
        assertRewritten(webp(20, 20, Box(0, 0, 20, 17)))
        assertRewritten(webp(1_001, 500))
        assertRewritten(shape(20, 20, Box(0, 0, 20, 20)))
    }

    @Test
    fun aWebpTheWidgetWouldNotReadIsRewritten() {
        assertKept(sized(LIMIT))
        assertRewritten(sized(LIMIT + 2))
    }

    @Test
    fun aCutWebpIsRewritten() {
        val whole = riff(picture(), profile)
        val header = profile.size - 4

        listOf(1, 3, header).forEach {
            assertRewritten(whole.copyOf(whole.size - it))
            assertRewritten(cut(whole, it))
        }
    }

    @Test
    fun bytesAfterTheEndAndAWrongRiffLengthAreRewritten() {
        val good = riff(picture())

        assertRewritten(good + ByteArray(1))
        assertRewritten(good + chunk("EXIF", ByteArray(4)))
        assertRewritten(riff(picture(), claimed = 0))
        assertRewritten(riff(picture(), claimed = good.size - 7L))
        assertRewritten(riff(picture(), claimed = 0xFFFFFFFF))
    }

    @Test
    fun aChunkThatIsNotOfAStillPictureIsRewritten() {
        // None of them is named by a flag.
        listOf("EXIF", "XMP ", "ANIM", "JUNK").forEach {
            assertRewritten(riff(picture(), chunk(it, ByteArray(4))))
            assertRewritten(riff(vp8x(0), picture(), chunk(it, ByteArray(4))))
        }
    }

    @Test
    fun aChunkThatStatesAFalseLengthIsRewritten() {
        listOf(1L, 3L, 6L, 0x7FFFFFFFL, 0xFFFFFFF8L, 0xFFFFFFFFL).forEach {
            assertRewritten(riff(picture(), chunk("ICCP", ByteArray(0), claimed = it)))
        }
        // A length of nothing, with something after it that is no chunk.
        assertRewritten(riff(picture(), chunk("ICCP", ByteArray(8), claimed = 0)))
        // An odd length without the byte that follows it.
        assertRewritten(riff(picture(), chunk("ICCP", ByteArray(5), padded = false)))
    }

    @Test
    fun manyEmptyChunksAreWalkedToTheEnd() {
        val empty = chunk("ICCP", ByteArray(0))

        assertKept(riff(picture(), *Array(1_000) { empty }))
    }

    @Test
    fun aCutPictureThatCannotBeDecodedIsRefused() {
        val whole = riff(picture())

        assertThrows(PictureRejectedException::class.java) { save(cut(whole, 4)) }
        assertThrows(PictureRejectedException::class.java) { save(whole.copyOf(10)) }
    }

    @Test
    fun aChosenPictureIsAlwaysRewritten() {
        assertRewritten(webp(20, 20, Box(1, 1, 18, 18)), fromPack = false)
        assertEquals("started.webp", File(root, PACK_FOLDER).list()?.single())
    }
}
