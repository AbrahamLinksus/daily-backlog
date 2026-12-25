package app.dailybacklog.nativekit.pictures

import app.dailybacklog.nativekit.logic.MadeUpCodec
import app.dailybacklog.nativekit.logic.PACK_FOLDER
import app.dailybacklog.nativekit.logic.PackImport
import app.dailybacklog.nativekit.logic.PictureImport
import app.dailybacklog.nativekit.logic.PictureJson
import app.dailybacklog.nativekit.logic.PictureRejectedException
import app.dailybacklog.nativekit.logic.SoundImport
import app.dailybacklog.nativekit.logic.dataUrl
import app.dailybacklog.nativekit.logic.shape
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.ByteArrayInputStream
import java.io.File
import java.io.InputStream

/** Chosen and included files, and the answers sent back. */
class PictureFilesTest {
    @get:Rule
    val temporary = TemporaryFolder()

    private val pack =
        "{\"format\":1,\"name\":\"Shapes\",\"states\":{\"started\":{\"image\":\"${dataUrl(shape())}\"}}}"

    private fun files(chosen: (String) -> InputStream): PictureFiles {
        val root = temporary.newFolder()
        val pictures = PictureImport(root, MadeUpCodec())
        val included =
            object : IncludedPacks {
                override fun names() = listOf("b.pack.json", "notes.txt", "a.pack.json")

                override fun open(name: String) = ByteArrayInputStream(pack.toByteArray())
            }
        return PictureFiles(
            chosen,
            included,
            pictures,
            PackImport(root, pictures, SoundImport(root) { 900L }),
            temporary.root,
        )
    }

    private fun scratchFiles() = temporary.root.listFiles().orEmpty().filter { it.isFile }

    @Test
    fun anIncludedPackIsImportedByItsName() {
        val files = files { error("not a chosen file") }

        val json = JSONObject(PictureJson.writePack(files.importPack("a.pack.json", PACK_FOLDER)))

        assertEquals(listOf("a.pack.json", "b.pack.json"), files.includedPacks())
        assertEquals("Shapes", json.getString("name"))
        val picture = json.getJSONObject("pictures").getJSONObject("started")
        assertEquals("$PACK_FOLDER/started.webp", picture.getString("file"))
        assertEquals(false, picture.getBoolean("mirror"))
    }

    @Test
    fun anImportClearsAStagedCopyLeftByAnAppThatDied() {
        val left = File(temporary.root, "backlog-pack-1.tmp").apply { writeText("x") }

        files { error("not a chosen file") }.importPack("a.pack.json", PACK_FOLDER)

        assertEquals(false, left.exists())
    }

    @Test
    fun aChosenPictureIsCopiedAndTheCopyRemoved() {
        val files = files { ByteArrayInputStream(shape()) }

        val report = files.inspect("content://made.up/1")

        assertEquals(true, report.seeThrough)
        assertEquals(10, files.save("content://made.up/1", PACK_FOLDER, "started").width)
        assertEquals(emptyList<File>(), scratchFiles())
    }

    @Test
    fun whateverTheServingAppThrowsIsARefusal() {
        val files = files { throw SecurityException("made up") }

        assertThrows(PictureRejectedException::class.java) { files.inspect("content://made.up/1") }
        assertEquals(emptyList<File>(), scratchFiles())
    }

    @Test
    fun aPictureStreamThatGivesNothingIsRefused() {
        val silent =
            object : InputStream() {
                override fun read(): Int = 0

                override fun read(buffer: ByteArray): Int = 0
            }

        assertThrows(PictureRejectedException::class.java) { files { silent }.inspect("x") }
        assertEquals(emptyList<File>(), scratchFiles())
    }

    @Test
    fun anOverLongPictureFileIsRefused() {
        val endless =
            object : InputStream() {
                override fun read(): Int = 0

                override fun read(buffer: ByteArray): Int = buffer.size
            }

        assertThrows(PictureRejectedException::class.java) { files { endless }.inspect("x") }
        assertEquals(emptyList<File>(), scratchFiles())
    }
}
