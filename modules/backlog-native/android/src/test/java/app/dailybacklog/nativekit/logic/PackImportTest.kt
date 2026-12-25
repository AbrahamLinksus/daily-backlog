package app.dailybacklog.nativekit.logic

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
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
import java.security.MessageDigest

/** Pack files (docs/LLD.md section 8.2), all built here from plain shapes and tones. */
class PackImportTest {
    @get:Rule
    val temporary = TemporaryFolder()

    private val root: File get() = temporary.root

    /** The tone's length is its size in bytes, in milliseconds. */
    private val sounds by lazy { SoundImport(root) { it.length() } }

    private fun import(
        input: InputStream,
        maxBytes: Long = PackReader.MAX_BYTES,
    ) = PackImport(root, PictureImport(root, MadeUpCodec()), sounds, maxBytes)
        .import(PACK_FOLDER) { input }

    private fun import(text: String) = import(ByteArrayInputStream(text.toByteArray()))

    private fun state(
        image: String? = dataUrl(shape()),
        sound: Any? = null,
        mirror: Boolean? = null,
    ) = JSONObject().put("image", image).put("sound", sound).put("mirror", mirror)

    private fun pack(
        vararg states: Pair<String, JSONObject>,
        name: String = "Shapes",
        format: Any = 1,
    ): String =
        JSONObject()
            .put("format", format)
            .put("name", name)
            .put("states", JSONObject(states.toMap()))
            .toString()

    private fun names() = root.walk().filter { it.isFile }.map { it.name }.sorted().toList()

    private fun assertRefused(text: String) {
        assertThrows(text.take(120), PackRefusedException::class.java) { import(text) }
        assertEquals(false, File(root, PACK_FOLDER).exists())
    }

    @Test
    fun picturesMirrorsAndSoundsAreStored() {
        val sound = dataUrl(tone(), "audio/wav")

        val result =
            import(pack("started" to state(mirror = true), "all_done" to state(null, sound)))

        assertEquals("Shapes", result.name)
        assertEquals(true, result.pictures[CharacterState.STARTED]?.mirror)
        val saved = requireNotNull(result.sounds[CharacterState.ALL_DONE])
        assertEquals("$PACK_FOLDER/sounds/${saved.hash}.wav", saved.file)
        assertEquals(0, result.soundsDropped)
        assertEquals(listOf("${saved.hash}.wav", "started.webp"), names())
    }

    @Test
    fun badSoundsAreDroppedAndCounted() {
        val result =
            import(
                pack(
                    "nothing_done" to state(sound = "data:audio/wav;base64,@@@@"),
                    "started" to state(sound = dataUrl(ByteArray(100) { 7 }, "audio/wav")),
                    "over_halfway" to state(sound = dataUrl(tone(10_200), "audio/wav")),
                    "nearly_there" to state(sound = dataUrl(tone(2_000_001), "audio/wav")),
                    "all_done" to state(sound = 5),
                    "given_up" to state(sound = "https://example.invalid/a.mp3"),
                ),
            )

        assertEquals(6, result.soundsDropped)
        assertEquals(6, result.pictures.size)
        assertEquals(emptyList<Any>(), result.sounds.values.toList())
        assertEquals(6, names().size)
    }

    @Test
    fun aSoundThatCannotBeStoredEndsTheImport() {
        val hash = MessageDigest.getInstance("SHA-256").digest(tone()).hex()
        // A folder with something in it, where the sound has to go.
        val failing =
            SoundImport(root) {
                File(root, "$PACK_FOLDER/sounds/$hash.wav/in the way").mkdirs()
                100L
            }
        val text = pack("started" to state(sound = dataUrl(tone(), "audio/wav")))

        assertThrows(IOException::class.java) {
            PackImport(root, PictureImport(root, MadeUpCodec()), failing)
                .import(PACK_FOLDER) { text.byteInputStream() }
        }
        assertEquals(false, File(root, PACK_FOLDER).exists())
    }

    @Test
    fun aStreamThatGivesNothingIsRefused() {
        val silent =
            object : InputStream() {
                override fun read(): Int = 0

                override fun read(buffer: ByteArray): Int = 0
            }

        assertThrows(PackRefusedException::class.java) { import(silent) }
        assertEquals(emptyList<String>(), names())
    }

    @Test
    fun anErrorOnClosingDoesNotRefuseAGoodPack() {
        val bytes = pack("started" to state()).toByteArray()
        val stubborn =
            object : ByteArrayInputStream(bytes) {
                override fun close(): Unit = throw IOException("made up")
            }

        assertEquals("Shapes", import(stubborn).name)
    }

    @Test
    fun anUnknownFormatABlankNameOrNothingUsableIsRefused() {
        assertRefused(pack("started" to state(), format = 2))
        assertRefused(pack("started" to state(), format = "1"))
        assertRefused(pack("started" to state(), name = "  "))
        assertRefused(pack())
        assertRefused(pack("dancing" to state()))
        assertRefused(pack("started" to state(null, "data:audio/wav;base64,AAAA")))
        assertRefused("{\"name\":\"a\",\"states\":{}}")
    }

    @Test
    fun oneBadPictureRefusesTheWholePack() {
        listOf(
            "data:image/svg+xml;base64,AAAA",
            "data:image/png;base64,",
            "data:image/png;base64,AA=A",
            dataUrl("not a picture".toByteArray()),
            dataUrl(shape(9_000, 9_000, null, carried = 0)),
            "https://example.invalid/a.png",
        ).forEach {
            assertRefused(pack("started" to state(), "all_done" to state(it)))
        }
    }

    @Test
    fun aDamagedFileIsRefused() {
        val good = pack("started" to state())

        listOf(
            "",
            "[]",
            "not json",
            good.dropLast(1),
            good.take(good.length / 2),
            "$good{}",
            good.replaceFirst("{", "{\"format\":1,"),
            "{\"x\":" + "[".repeat(100) + "]".repeat(100) + "}",
        ).forEach(::assertRefused)
    }

    @Test
    fun aFileOverTheLimitIsRefusedWhileItIsRead() {
        val endless =
            object : InputStream() {
                override fun read(): Int = 'a'.code

                override fun read(
                    buffer: ByteArray,
                    from: Int,
                    length: Int,
                ): Int = length.also { buffer.fill(' '.code.toByte(), from, from + length) }
            }
        val start = ByteArrayInputStream("{\"format\":1,".toByteArray())

        val error =
            assertThrows(PackRefusedException::class.java) {
                import(SequenceInputStream(start, endless))
            }

        assertEquals("file too large", error.message)
        assertEquals(40_000_000L, PackReader.MAX_BYTES)
        val good = pack("started" to state()).toByteArray()
        assertThrows(PackRefusedException::class.java) {
            import(ByteArrayInputStream(good), good.size - 1L)
        }
        assertNotNull(import(ByteArrayInputStream(good), good.size.toLong()))
    }

    @Test
    fun aFileThatStopsBeingReadableIsRefused() {
        val broken =
            object : InputStream() {
                override fun read(): Int = throw IOException("made up")
            }

        assertThrows(PackRefusedException::class.java) { import(broken) }
        assertEquals(emptyList<String>(), names())
    }

    @Test
    fun theNameIsTrimmedAndNamesNoFile() {
        val result = import(pack("started" to state(), name = "  ../../evil name ${"x".repeat(40)}"))

        assertEquals("../../evil name xxxxxxxxxxxxxx", result.name)
        assertEquals(listOf("started.webp"), names())
    }

    @Test
    fun unknownKeysEscapesAndByteOrderMarkAreRead() {
        val image = dataUrl(shape()).replace("/", "\\/")
        val text =
            "\ufeff { \"later\": [1.5e3, true, null, {\"a\":\"\\u0041\"}], \"format\": 1," +
                "\"name\":\"\\ud83d\\ude00 \\n\",\"states\":{\"started\":{\"image\":\"$image\"}}}"

        val result = import(text)

        assertEquals("\ud83d\ude00", result.name)
        assertTrue(CharacterState.STARTED in result.pictures)
    }

    @Test
    fun aFolderThatIsNotNewIsLeftAlone() {
        File(root, PACK_FOLDER).mkdirs()
        File(root, "$PACK_FOLDER/keep").writeText("x")

        assertThrows(IllegalArgumentException::class.java) { import(pack("started" to state())) }
        assertEquals(listOf("keep"), names())
    }
}
