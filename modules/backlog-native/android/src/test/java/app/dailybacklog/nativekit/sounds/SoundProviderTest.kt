package app.dailybacklog.nativekit.sounds

import android.database.MatrixCursor
import android.net.Uri
import android.os.Binder
import android.os.ParcelFileDescriptor
import android.os.Process
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File
import java.io.FileNotFoundException

private const val PACK = "00000000-0000-4000-8000-000000000001"
private const val SYSTEM_UI_UID = 10_050
private const val OTHER_UID = 10_999
private const val SHELL_UID = 2000

/** The exported provider itself (docs/LLD.md section 13.6), with Android's classes stood in. */
class SoundProviderTest {
    @get:Rule
    val temporary = TemporaryFolder()

    private val hash = "ab".repeat(32)
    private val provider = SoundProvider()
    private lateinit var sound: File

    private fun uri(path: String = "$PACK/$hash") = Uri.parse("content://$APP.sounds/$path")

    @Before
    fun aStoredSoundAndItsNeighbours() {
        val root = temporary.root
        sound = File(root, "packs/$PACK/sounds/$hash.ogg")
        sound.parentFile?.mkdirs()
        sound.writeText("made up")
        File(root, "secret.db").writeText("private")
        File(root, "packs/$PACK/$hash.png").writeText("picture")
        val packages =
            mapOf(
                SYSTEM_UI_UID to arrayOf("com.android.systemui"),
                OTHER_UID to arrayOf("com.android.systemui.fake", "com.example.systemui"),
                SHELL_UID to arrayOf("com.android.shell"),
            )
        provider.attach(FakeApp(root, packagesByUid = packages))
        Binder.callingUid = Process.OWN_UID
    }

    private fun everyRead() =
        listOf<() -> Any?>(
            { provider.openFile(uri(), "r") },
            { provider.query(uri(), null, null, null, null) },
            { provider.getType(uri()) },
        )

    @Test
    fun theAppAndroidAndSystemUiReadTheFileReadOnly() {
        listOf(Process.OWN_UID, 1000, SYSTEM_UI_UID).forEach {
            Binder.callingUid = it

            val opened = provider.openFile(uri(), "r")

            assertEquals(sound, opened.file)
            assertEquals(ParcelFileDescriptor.MODE_READ_ONLY, opened.mode)
            assertEquals("audio/ogg", provider.getType(uri()))
        }
    }

    @Test
    fun anyoneElseIsRefusedEveryReadIncludingAPretendSystemUiAndNoCaller() {
        // 0 and -1: no package at all. The fake names are only like System UI's.
        listOf(OTHER_UID, SHELL_UID, 0, -1, 10_001).forEach { uid ->
            Binder.callingUid = uid

            everyRead().forEach { assertThrows(SecurityException::class.java) { it() } }
        }
    }

    @Test
    fun aRefusedCallerLearnsNothingAboutWhetherASoundExists() {
        Binder.callingUid = OTHER_UID

        assertThrows(SecurityException::class.java) {
            provider.openFile(uri("$PACK/${"0".repeat(64)}"), "r")
        }
    }

    @Test
    fun noModeButReadOpensAFile() {
        listOf("w", "wt", "wa", "rw", "rwt", "", "R").forEach {
            assertThrows(it, SecurityException::class.java) { provider.openFile(uri(), it) }
        }
        assertEquals("made up", sound.readText())
    }

    @Test
    fun everyWriteCallIsRefusedForEveryCaller() {
        listOf(Process.OWN_UID, 1000, SYSTEM_UI_UID, OTHER_UID).forEach {
            Binder.callingUid = it
            listOf<() -> Any?>(
                { provider.insert(uri(), null) },
                { provider.update(uri(), null, null, null) },
                { provider.delete(uri(), null, null) },
            ).forEach { write ->
                assertThrows(UnsupportedOperationException::class.java) { write() }
            }
        }
        assertEquals("made up", sound.readText())
    }

    @Test
    fun theQueryAnswersTheTitleOnlyAndNeverListsFiles() {
        val cursor: Any = provider.query(uri(), arrayOf("_data", "_size"), "1=1", null, null)
        val answer = cursor as MatrixCursor

        assertEquals(listOf("title"), answer.columns.toList())
        assertEquals(listOf(listOf<Any>("Character sound")), answer.rows)
        val folder: Any = provider.query(uri(PACK), null, null, null, null)
        assertEquals(0, (folder as MatrixCursor).rows.size)
    }

    @Test
    fun nothingOutsideASoundFolderIsOpenedPlainOrEncoded() {
        listOf(
            "",
            "secret.db",
            PACK,
            "$PACK/$hash/extra",
            "$PACK/$hash.ogg",
            "$PACK/../../secret.db",
            "../secret.db",
            "%2E%2E/secret.db",
            "$PACK/%2E%2E%2F%2E%2E%2F%2E%2E%2Fsecret.db",
            "$PACK%2F$hash",
            "$PACK%2F..%2F$PACK/$hash",
            "$PACK/$hash%00",
            "$PACK/$hash%0A",
            "$PACK/${hash.uppercase()}",
            "$PACK%5C..%5C$PACK/$hash",
            "$PACK/%252E%252E",
        ).forEach {
            assertThrows(it, FileNotFoundException::class.java) { provider.openFile(uri(it), "r") }
            assertNull(it, provider.getType(uri(it)))
        }
    }

    @Test
    fun aDeletedSoundIsNotFound() {
        sound.delete()

        assertThrows(FileNotFoundException::class.java) { provider.openFile(uri(), "r") }
    }
}
