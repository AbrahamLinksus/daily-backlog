package app.dailybacklog.nativekit.logic

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.ByteArrayInputStream
import java.io.File
import java.io.IOException
import java.io.InputStream

private const val PACK = "00000000-0000-4000-8000-000000000001"
private const val SECOND = "00000000-0000-4000-8000-000000000002"
private const val FOLDER = "packs/$PACK/sounds"

/** Limits, failures and hostile input around choosing a sound (docs/LLD.md section 8.7). */
class SoundEdgeTest {
    @get:Rule
    val temporary = TemporaryFolder()

    private val root: File get() = temporary.root

    /** A silent WAV start, [mark] to tell files apart, and [size] bytes in all. */
    private fun wav(
        size: Int = 100,
        mark: Byte = 0,
    ) = ByteArray(size).also {
        "RIFF\u0000\u0000\u0000\u0000WAVE".toByteArray().copyInto(it)
        it[size - 1] = mark
    }

    private fun save(
        bytes: ByteArray,
        lengthMs: Long? = 900,
        folder: String = FOLDER,
    ) = SoundImport(root) { lengthMs }.save(folder) { ByteArrayInputStream(bytes) }

    private fun saved(
        bytes: ByteArray,
        folder: String = FOLDER,
    ) = save(bytes, folder = folder) as SoundImportResult.Saved

    private fun files() =
        root.walk().filter { it.isFile }.map { it.relativeTo(root).invariantSeparatorsPath }.toSet()

    @Test
    fun sizeJustUnderAtAndOverTheLimit() {
        assertEquals(1_999_999L, saved(wav(1_999_999)).bytes)
        assertEquals(2_000_000L, saved(wav(2_000_000)).bytes)
        assertEquals(
            SoundImportResult.Refused(SoundProblem.TOO_LARGE),
            save(wav(2_000_001)),
        )
        assertEquals(2, files().size)
    }

    @Test
    fun anEndlessFileStopsBeingReadAtTheLimit() {
        var read = 0L
        val endless =
            object : InputStream() {
                override fun read(): Int = 0

                override fun read(
                    b: ByteArray,
                    off: Int,
                    len: Int,
                ): Int = len.also { read += it }
            }

        val result = SoundImport(root) { 1L }.save(FOLDER) { endless }

        assertEquals(SoundImportResult.Refused(SoundProblem.TOO_LARGE), result)
        assertEquals(true, read <= 2_000_000 + DEFAULT_BUFFER_SIZE)
        assertEquals(emptySet<String>(), files())
    }

    @Test
    fun lengthJustUnderAtAndOverTheLimit() {
        assertEquals(true, save(wav(mark = 1), 10_099) is SoundImportResult.Saved)
        assertEquals(true, save(wav(mark = 2), 10_100) is SoundImportResult.Saved)
        assertEquals(SoundImportResult.Refused(SoundProblem.TOO_LONG), save(wav(mark = 3), 10_101))
        assertEquals(2, files().size)
    }

    @Test
    fun anEmptyFileIsNotAudioAndNoFolderStays() {
        assertEquals(SoundImportResult.Refused(SoundProblem.NOT_AUDIO), save(ByteArray(0)))
        assertEquals(false, File(root, "packs").exists())
    }

    @Test
    fun contentThatIsNotOneOfTheFourTypesIsRefusedWhateverItClaims() {
        listOf("RIFF....AVI LIST", "\u0089PNG\r\n\u001a\n....", "PK\u0003\u0004........", "<html></html>")
            .forEach {
                val bytes = it.toByteArray(Charsets.ISO_8859_1).copyOf(64)

                assertEquals(it, SoundImportResult.Refused(SoundProblem.NOT_AUDIO), save(bytes))
            }
    }

    @Test
    fun everyRefusalAndFailureLeavesTheOldSoundUnchanged() {
        val old = saved(wav())
        val attempts =
            listOf<() -> Unit>(
                { save(ByteArray(0)) },
                { save(wav(2_000_001)) },
                { save(wav(mark = 1), null) },
                { save(wav(mark = 2), 60_000) },
                // The same bytes as the old sound, now refused.
                { save(wav(), null) },
            )

        attempts.forEach {
            it()

            assertEquals(setOf(old.file), files())
            assertArrayEquals(wav(), File(root, old.file).readBytes())
        }
    }

    @Test
    fun aFullDiskWhileCheckingLeavesOnlyTheOldSound() {
        val old = saved(wav())

        assertThrows(IOException::class.java) {
            SoundImport(root) { throw IOException("No space left on device") }
                .save(FOLDER) { ByteArrayInputStream(wav(mark = 1)) }
        }

        assertEquals(setOf(old.file), files())
    }

    @Test
    fun aCopyLeftByAClosedAppIsRemovedAtTheNextChoice() {
        File(root, FOLDER).mkdirs()
        File(root, "$FOLDER/.new-123.tmp").writeBytes(wav(50))

        val result = saved(wav())

        assertEquals(setOf(result.file), files())
    }

    @Test
    fun replacingTwiceQuicklyKeepsEveryStoredFileForTheCallerToDelete() {
        val first = saved(wav(mark = 1))
        val second = saved(wav(mark = 2))
        val third = saved(wav(mark = 3))

        assertEquals(setOf(first.file, second.file, third.file), files())
    }

    @Test
    fun theSameFileInTwoPacksIsStoredInEachAndOutlivesEither() {
        val first = saved(wav())
        val second = saved(wav(), "packs/$SECOND/sounds")
        assertEquals(first.hash, second.hash)

        File(root, first.file).delete()

        assertEquals(File(root, second.file), SoundFolder.find(root, PACK, first.hash))
        assertEquals(false, SoundFolder.isIntact(root, stored(first)))
        assertEquals(true, SoundFolder.isIntact(root, stored(second)))
    }

    @Test
    fun aPathWithDotsSlashesOddCharactersOrNoNameIsNeverAStoredSound() {
        val hash = "ab".repeat(32)
        val good = "$FOLDER/$hash.wav"
        listOf(
            "",
            hash,
            "$FOLDER/",
            "$FOLDER/.wav",
            "$FOLDER/../$hash.wav",
            "$FOLDER/../../../$hash.wav",
            "/$good",
            "file://$good",
            good.replace('/', '\\'),
            "$good ",
            "$good\n",
            "$good\u0000",
            "$FOLDER/$hash.WAV",
            "$FOLDER/$hash.exe",
            "$FOLDER/my song (1)\u00e9.wav",
            "packs/%2E%2E/sounds/$hash.wav",
        ).forEach { assertNull(it, SoundFolder.stored(it, hash)) }
        listOf("", "$FOLDER/", "$FOLDER/x", "packs/../sounds", "packs\\$PACK\\sounds")
            .forEach { assertEquals(it, false, SoundFolder.isFolder(it)) }
    }

    @Test
    fun playRefusesAnUnknownStateKindVersionOrPath() {
        listOf(
            """{"version":1,"kind":"crew","name":"celebrating"}""",
            """{"version":1,"kind":"url","path":"x"}""",
            """{"version":2,"kind":"crew","name":"started"}""",
            """{"version":1,"kind":"file","path":"../../x.wav","hash":"x"}""",
            "not json",
        ).forEach {
            assertThrows(it, PayloadException::class.java) { SoundJson.readSound(it) }
        }
    }

    private fun stored(saved: SoundImportResult.Saved) =
        requireNotNull(SoundFolder.stored(saved.file, saved.hash))
}
