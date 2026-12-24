package app.dailybacklog.nativekit.logic

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.ByteArrayInputStream
import java.io.File
import java.io.IOException
import java.io.InputStream
import java.io.SequenceInputStream
import kotlin.random.Random

private const val PACK = "00000000-0000-4000-8000-000000000001"
private const val FOLDER = "packs/$PACK/sounds"

/** A plain silent WAV header and [size] bytes in all, made here. */
private fun wav(size: Int = 100): ByteArray =
    ByteArray(size).also { "RIFF\u0000\u0000\u0000\u0000WAVE".toByteArray().copyInto(it) }

/** Choosing a sound: checks and storage (docs/LLD.md section 8.7). The decoder is made up. */
class SoundImportTest {
    @get:Rule
    val temporary = TemporaryFolder()

    private var decoded = 0

    private val root: File get() = temporary.root

    private fun save(
        bytes: ByteArray,
        lengthMs: Long? = 900,
    ) = SoundImport(root) {
        decoded++
        lengthMs
    }.save(FOLDER) { ByteArrayInputStream(bytes) }

    private fun files() = root.walk().filter { it != root }.map { it.name }.toList()

    private fun refused(problem: SoundProblem) = SoundImportResult.Refused(problem)

    @Test
    fun aGoodSoundIsCopiedUnchangedAndNamedAfterItsHash() {
        val result = save(wav()) as SoundImportResult.Saved

        assertEquals("$FOLDER/${result.hash}.wav", result.file)
        assertArrayEquals(wav(), File(root, result.file).readBytes())
        assertEquals(100L to 900L, result.bytes to result.durationMs)
        val stored = requireNotNull(SoundFolder.stored(result.file, result.hash))
        assertTrue(SoundFolder.isIntact(root, stored))
        assertEquals(result, save(wav()))
        assertEquals(4, files().size)
    }

    @Test
    fun sizeIsCheckedFirstAndLeavesNothing() {
        assertEquals(refused(SoundProblem.TOO_LARGE), save(ByteArray(2_000_001), null))
        assertEquals(0, decoded)
        assertEquals(emptyList<String>(), files())
        assertTrue(save(wav(2_000_000)) is SoundImportResult.Saved)
    }

    @Test
    fun randomBytesAreRefusedByTheirStartBeforeDecoding() {
        val bytes = Random(7).nextBytes(500).also { it[0] = 1 }

        assertEquals(refused(SoundProblem.NOT_AUDIO), save(bytes))
        assertEquals(refused(SoundProblem.NOT_AUDIO), save(ByteArray(3)))
        assertEquals(0, decoded)
        assertEquals(emptyList<String>(), files())
    }

    @Test
    fun eachAllowedStartGivesItsType() {
        val starts =
            mapOf(
                "ID3" to "mp3",
                "\u00FF\u00FB" to "mp3",
                "\u0000\u0000\u0000\u0018ftypM4A " to "m4a",
                "OggS" to "ogg",
            )
        starts.forEach { (start, type) ->
            val bytes = start.toByteArray(Charsets.ISO_8859_1).copyOf(64)

            assertEquals(type, (save(bytes) as SoundImportResult.Saved).type.wire)
        }
        val adts = byteArrayOf(-1, -15).copyOf(64)
        assertEquals(refused(SoundProblem.NOT_AUDIO), save(adts))
    }

    @Test
    fun aFileThatCannotBeDecodedOrIsTooLongIsRemoved() {
        assertEquals(refused(SoundProblem.NOT_AUDIO), save(wav(), null))
        assertEquals(refused(SoundProblem.TOO_LONG), save(wav(), 10_101))
        assertEquals(emptyList<String>(), files())
        assertTrue(save(wav(), 10_100) is SoundImportResult.Saved)
    }

    @Test
    fun aCopyThatStopsHalfwayLeavesNothingAndTheOldSoundStays() {
        val old = save(wav()) as SoundImportResult.Saved
        val broken =
            object : InputStream() {
                override fun read(): Int = throw IOException("gone")
            }
        val halfway = SequenceInputStream(ByteArrayInputStream(wav(50)), broken)

        assertThrows(IOException::class.java) {
            SoundImport(root) { 900L }.save(FOLDER) { halfway }
        }

        assertEquals(listOf("packs", PACK, "sounds", "${old.hash}.wav"), files())
    }

    @Test
    fun onlyAPacksSoundFolderIsAccepted() {
        listOf("packs/x/sounds", "$FOLDER/..", "/$FOLDER", "packs/$PACK").forEach {
            assertThrows(IllegalArgumentException::class.java) {
                SoundImport(root) { 900L }.save(it) { ByteArrayInputStream(wav()) }
            }
        }
        assertEquals(emptyList<String>(), files())
    }

    @Test
    fun onlyTheExactFormNamesAStoredFile() {
        val saved = save(wav()) as SoundImportResult.Saved

        assertEquals(File(root, saved.file), SoundFolder.find(root, PACK, saved.hash))
        assertEquals(File(root, saved.file), SoundFolder.find(root, OTHER, saved.hash))
        listOf("..", ".", "", "$PACK/..", "x").forEach {
            assertNull(it, SoundFolder.find(root, it, saved.hash))
        }
        assertNull(SoundFolder.find(root, PACK, "../${saved.hash}"))
        assertNull(SoundFolder.find(root, PACK, "a".repeat(64)))
        assertNull(SoundFolder.stored("${saved.file}/..", saved.hash))
        assertNull(SoundFolder.stored(saved.file, "a".repeat(64)))
    }

    @Test
    fun aMissingOrChangedFileIsNotUsed() {
        val saved = save(wav()) as SoundImportResult.Saved
        val sound = requireNotNull(SoundFolder.stored(saved.file, saved.hash))

        File(root, saved.file).writeBytes(wav(99))
        assertEquals(false, SoundFolder.isIntact(root, sound))
        File(root, saved.file).delete()
        assertEquals(false, SoundFolder.isIntact(root, sound))
    }

    @Test
    fun onlyTheAppAndroidAndSystemUiMayRead() {
        val own = 10_123

        fun allowed(
            uid: Int,
            vararg packages: String,
        ) = SoundCallers.allowed(uid, own) { packages.toList() }

        assertTrue(allowed(own))
        assertTrue(allowed(1000))
        assertTrue(allowed(10_050, "com.android.systemui"))
        assertEquals(false, allowed(10_124, "com.example.other"))
        assertEquals(false, allowed(2000, "com.android.shell"))
        assertEquals(false, allowed(0))
    }
}
