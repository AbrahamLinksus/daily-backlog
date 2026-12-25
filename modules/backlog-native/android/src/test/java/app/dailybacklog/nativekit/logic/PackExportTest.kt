package app.dailybacklog.nativekit.logic

import org.json.JSONObject
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File
import java.io.IOException

private const val COPY_ID = "00000000-0000-4000-8000-000000000002"
private const val COPY_FOLDER = "packs/$COPY_ID"
private const val FILE = "Shapes.pack.json"

/** A saved pack file (docs/LLD.md sections 8.2 and 8.7), from made-up pictures and tones. */
class PackExportTest {
    @get:Rule
    val temporary = TemporaryFolder()

    private val root: File by lazy { temporary.newFolder("files") }
    private val scratch: File by lazy { temporary.newFolder("cache") }
    private val folder = FakeChosenFolder()

    private fun export(
        manifest: PackManifest,
        fileName: String = FILE,
        maxBytes: Long = PackReader.MAX_BYTES,
    ) = PackExport(root, scratch, maxBytes).export(manifest, folder, fileName)

    private fun import(
        packFolder: String,
        bytes: ByteArray,
    ) = PackImport(root, PictureImport(root, WebpCodec()), SoundImport(root) { it.length() })
        .import(packFolder) { bytes.inputStream() }

    private fun mp3(): ByteArray = ByteArray(60) { 3 }.also { "ID3".toByteArray().copyInto(it) }

    /** A pack as the phone holds it: imported from a hand-written file. */
    private fun stored(name: String = "Shapes"): ImportedPack {
        val states =
            JSONObject()
                .put(
                    "started",
                    JSONObject()
                        .put("image", dataUrl(shape(2_000, 1_000, Box(100, 100, 1_600, 800))))
                        .put("mirror", true)
                        .put("sound", dataUrl(tone(), "audio/x-wav")),
                ).put(
                    "all_done",
                    JSONObject().put("image", dataUrl(webp(flags = 0x02), "image/webp")),
                ).put("given_up", JSONObject().put("sound", dataUrl(mp3(), "audio/mpeg")))
        val text = JSONObject().put("format", 1).put("name", name).put("states", states)
        return import(PACK_FOLDER, text.toString().toByteArray())
    }

    private fun manifestOf(pack: ImportedPack) =
        PackManifest(
            pack.name,
            pack.pictures.mapValues { (_, it) -> ManifestPicture(it.picture.file, it.mirror) },
            pack.sounds.mapValues { (_, it) -> it.file },
        )

    private fun bytes(path: String) = File(root, path).readBytes()

    private fun saved(name: String = FILE) = JSONObject(String(requireNotNull(folder.files[name])))

    private fun assertNothingSaved() {
        assertEquals(emptyList<String>(), folder.names())
        assertEquals(emptyList<String>(), scratch.list().orEmpty().toList())
    }

    @Test
    fun aSavedPackImportsWithTheSamePicturesMirrorsAndSounds() {
        val first = stored()

        export(manifestOf(first))
        val second = import(COPY_FOLDER, requireNotNull(folder.files[FILE]))

        assertEquals(first.name, second.name)
        assertEquals(0, second.soundsDropped)
        assertEquals(first.pictures.keys, second.pictures.keys)
        first.pictures.forEach { (state, it) ->
            val copy = requireNotNull(second.pictures[state])
            assertEquals(it.mirror, copy.mirror)
            assertEquals(it.picture.width, copy.picture.width)
            assertEquals(it.picture.height, copy.picture.height)
            assertEquals(it.picture.animated, copy.picture.animated)
            assertArrayEquals(bytes(it.picture.file), bytes(copy.picture.file))
            assertArrayEquals(bytes(it.picture.stillFile), bytes(copy.picture.stillFile))
        }
        assertEquals(first.sounds.keys, second.sounds.keys)
        first.sounds.forEach { (state, it) ->
            assertEquals(it.hash, second.sounds[state]?.hash)
            assertEquals(it.type, second.sounds[state]?.type)
        }
        assertEquals(listOf(FILE), folder.names())
        assertEquals(emptyList<String>(), scratch.list().orEmpty().toList())
    }

    @Test
    fun theFileHasTheAgreedFormat() {
        export(manifestOf(stored()))

        val json = saved()
        val states = json.getJSONObject("states")
        assertEquals(1, json.getInt("format"))
        assertEquals("Shapes", json.getString("name"))
        assertEquals(setOf("started", "all_done", "given_up"), states.keys().asSequence().toSet())
        val started = states.getJSONObject("started")
        assertEquals(true, started.getBoolean("mirror"))
        assertEquals("data:image/webp;base64,", started.getString("image").take(23))
        assertEquals("data:audio/wav;base64,", started.getString("sound").take(22))
        assertEquals(false, states.getJSONObject("all_done").getBoolean("mirror"))
        assertEquals(false, states.getJSONObject("given_up").has("image"))
        val given = states.getJSONObject("given_up").getString("sound")
        assertEquals("data:audio/mpeg;base64,", given.take(23))
    }

    @Test
    fun aNameWithQuotesAndOtherLettersIsKept() {
        val name = "A \"b\" \\ c/d \u00e9 \ud83d\ude00"

        export(manifestOf(stored(name)))

        assertEquals(name, saved().getString("name"))
    }

    @Test
    fun aFileThatIsGoneSavesNothing() {
        val pack = stored()
        File(root, requireNotNull(pack.sounds[CharacterState.STARTED]).file).delete()

        assertThrows(IOException::class.java) { export(manifestOf(pack)) }

        assertNothingSaved()
        assertEquals(0, folder.created)
    }

    @Test
    fun aPackOverTheLimitOfAPackFileSavesNothing() {
        val manifest = manifestOf(stored())
        export(manifest)
        val size = requireNotNull(folder.files.remove(FILE)).size.toLong()

        assertThrows(IOException::class.java) { export(manifest, maxBytes = size - 1) }
        assertNothingSaved()

        export(manifest, maxBytes = size)
        assertEquals(listOf(FILE), folder.names())
    }

    @Test
    fun aPackWithNothingInItIsNotSaved() {
        assertThrows(IOException::class.java) {
            export(PackManifest("Empty", emptyMap(), emptyMap()))
        }

        assertNothingSaved()
    }

    @Test
    fun onlyThePicturesAndSoundsOfAPackAreRead() {
        File(root, "secret.webp").writeText("x")
        listOf(
            "secret.webp",
            "../cache/x.webp",
            "$PACK_FOLDER/../../secret.webp",
            "$PACK_FOLDER/started.txt",
        ).forEach {
            val picture = mapOf(CharacterState.STARTED to ManifestPicture(it, false))
            val sound = mapOf(CharacterState.STARTED to it)

            assertThrows(it, IOException::class.java) {
                export(PackManifest("a", picture, emptyMap()))
            }
            assertThrows(it, IOException::class.java) {
                export(PackManifest("a", emptyMap(), sound))
            }
        }
        assertNothingSaved()
    }

    @Test
    fun aSaveThatStopsPartWayLeavesNoFile() {
        val manifest = manifestOf(stored())
        folder.stopsPartWay = true

        assertThrows(IOException::class.java) { export(manifest) }

        assertNothingSaved()
    }

    @Test
    fun anErrorOnClosingOrRenamingLeavesNoFile() {
        val manifest = manifestOf(stored())
        folder.failsOnClose = true
        assertThrows(IOException::class.java) { export(manifest) }
        assertNothingSaved()

        folder.failsOnClose = false
        folder.failsToRename = true
        assertThrows(IOException::class.java) { export(manifest) }
        assertNothingSaved()
    }

    @Test
    fun aHalfFileThatCannotBeRemovedDoesNotLookLikeAPack() {
        val manifest = manifestOf(stored())
        folder.stopsPartWay = true
        folder.failsToDelete = true

        assertThrows(IOException::class.java) { export(manifest) }

        assertEquals(listOf("$FILE.part"), folder.names())
    }

    @Test
    fun aRefusedRemovalIsNoted() {
        val notes = mutableListOf<String>()
        folder.stopsPartWay = true
        folder.refusesToDelete = true

        assertThrows(IOException::class.java) {
            PackExport(root, scratch, note = { notes += it })
                .export(manifestOf(stored()), folder, FILE)
        }

        assertEquals(listOf("part file left"), notes)
    }

    @Test
    fun aPartFileFromAnEarlierSaveIsNotTouched() {
        folder.files["$FILE.part"] = "old".toByteArray()
        folder.failsToRename = true

        assertThrows(IOException::class.java) { export(manifestOf(stored())) }

        assertEquals("old", String(requireNotNull(folder.files["$FILE.part"])))
    }

    @Test
    fun aStagedCopyLeftByAnAppThatDiedIsCleared() {
        val left = File(scratch, "backlog-pack-1.tmp").apply { writeText("x") }
        val other = File(scratch, "other.tmp").apply { writeText("x") }

        export(manifestOf(stored()))

        assertEquals(false, left.exists())
        assertEquals(true, other.exists())
    }

    @Test
    fun theStagedCopyOfARunningSaveIsNotCleared() {
        folder.onCreate = { StagedPacks.clearLeftovers(scratch) }

        export(manifestOf(stored()))

        assertEquals(listOf(FILE), folder.names())
        assertEquals(emptyList<String>(), scratch.list().orEmpty().toList())
    }

    @Test
    fun aFileAlreadyThereIsNotReplaced() {
        val manifest = manifestOf(stored())
        folder.files["shapes.pack.json"] = "old".toByteArray()

        export(manifest)
        export(manifest)

        assertEquals("old", String(requireNotNull(folder.files["shapes.pack.json"])))
        assertEquals(
            listOf("shapes.pack.json", "Shapes (2).pack.json", "Shapes (3).pack.json"),
            folder.names(),
        )
    }

    @Test
    fun charactersAFileNameCannotHaveAreReplaced() {
        export(manifestOf(stored()), "a/b\\c:d*e?f\"g<h>i|j\nk.pack.json")

        assertEquals(listOf("a_b_c_d_e_f_g_h_i_j_k.pack.json"), folder.names())
    }
}
