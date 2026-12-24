package app.dailybacklog.nativekit.sounds

import android.content.ContentResolver
import android.net.Uri
import app.dailybacklog.nativekit.logic.SoundImport
import app.dailybacklog.nativekit.logic.SoundImportResult
import app.dailybacklog.nativekit.logic.SoundProblem
import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.ByteArrayInputStream
import java.io.IOException
import java.io.InputStream
import java.io.SequenceInputStream

private const val FOLDER = "packs/00000000-0000-4000-8000-000000000001/sounds"

/** Reading the file the owner picked, through Android's resolver (docs/LLD.md section 8.7). */
class SoundCheckerTest {
    @get:Rule
    val temporary = TemporaryFolder()

    private val wav =
        ByteArray(100).also { "RIFF\u0000\u0000\u0000\u0000WAVE".toByteArray().copyInto(it) }

    private fun save(
        uri: String = "content://made.up/1",
        open: () -> InputStream?,
    ): SoundImportResult {
        val resolver =
            object : ContentResolver(null) {
                // Final on a phone, open in the jar the tests run against.
                @Suppress("OVERRIDING_FINAL_MEMBER")
                override fun openInputStream(uri: Uri): InputStream? = open()
            }
        return SoundChecker(resolver, SoundImport(temporary.root) { 900L }).save(uri, FOLDER)
    }

    private fun names() = temporary.root.walk().filter { it.isFile }.map { it.name }.toList()

    @Test
    fun theStoredNameComesFromTheContentNeverFromTheChosenName() {
        listOf(
            "content://made.up/../../evil.mp3",
            "file:///made/up/a%2F..%2Fb",
            "content://made.up/%00 ;?*.exe",
            "content://made.up/",
            "",
        ).forEach {
            val result = save(it) { ByteArrayInputStream(wav) } as SoundImportResult.Saved

            assertEquals("$FOLDER/${result.hash}.wav", result.file)
        }
        assertEquals(1, names().size)
    }

    @Test
    fun aFileThatCannotBeReadIsRefusedAndLeavesTheOldSound() {
        val old = save { ByteArrayInputStream(wav) } as SoundImportResult.Saved
        val broken =
            object : InputStream() {
                override fun read(): Int = throw IOException("No space left on device")
            }
        val refused = SoundImportResult.Refused(SoundProblem.NOT_AUDIO)

        assertEquals(refused, save { null })
        assertEquals(refused, save { throw IOException() })
        assertEquals(refused, save { throw SecurityException() })
        assertEquals(refused, save { SequenceInputStream(ByteArrayInputStream(wav), broken) })
        assertEquals(listOf("${old.hash}.wav"), names())
    }

    @Test
    fun whateverTheServingAppThrowsIsARefusalAndOurOwnMistakeIsNot() {
        val refused = SoundImportResult.Refused(SoundProblem.NOT_AUDIO)
        val broken =
            object : InputStream() {
                override fun read(): Int = throw IllegalStateException("made up")
            }

        assertEquals(refused, save { throw IllegalArgumentException("made up") })
        assertEquals(refused, save { throw NullPointerException() })
        assertEquals(refused, save { broken })
        assertEquals(emptyList<String>(), names())
        val checker =
            SoundChecker(object : ContentResolver(null) {}, SoundImport(temporary.root) { 900L })
        assertThrows(IllegalArgumentException::class.java) { checker.save("content://x/1", "packs") }
    }
}
