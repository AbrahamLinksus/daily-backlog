package app.dailybacklog.nativekit.logic

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File

/** Trimming, scaling and the report of docs/LLD.md section 13.2. */
class PictureImportTest {
    @get:Rule
    val temporary = TemporaryFolder()

    private val codec = MadeUpCodec()
    private val root: File get() = temporary.root
    private val pictures by lazy { PictureImport(File(root, "files"), codec) }

    private fun file(bytes: ByteArray) = temporary.newFile().apply { writeBytes(bytes) }

    private fun drawn(path: String) = File(root, "files/$path").readText()

    private fun save(bytes: ByteArray) = pictures.save(file(bytes), PACK_FOLDER, "started")

    private fun stored() = File(root, "files").walk().filter { it.isFile }.map { it.name }.toList()

    private fun twoFrameGif(): ByteArray {
        val frame = byteArrayOf(0x2C, 0, 0, 0, 0, 1, 0, 1, 0, 0, 2, 2, 0x4C, 0x01, 0)
        val head = "GIF89a".toByteArray() + byteArrayOf(1, 0, 1, 0, 0, 0, 0)
        return head + frame + frame + byteArrayOf(0x3B)
    }

    @Test
    fun theEmptyBorderIsTrimmed() {
        val saved = save(shape(solid = Box(5, 4, 10, 12)))

        assertEquals("5,4,10,12 10x12", drawn(saved.file))
        assertEquals(SavedPicture("$PACK_FOLDER/started.webp", saved.file, 10, 12, false), saved)
        assertEquals(listOf("started.webp"), stored())
    }

    @Test
    fun theLongerSideIsScaledToAThousand() {
        val saved = save(shape(5000, 2500, Box(0, 0, 5000, 2500)))

        assertEquals(1000 to 500, saved.width to saved.height)
        assertEquals(listOf(2), codec.samples)
        assertEquals(1, PictureRules.sampleFor(PictureSize(2048, 2048)))
    }

    @Test
    fun touchingTheTopLeftOrRightIsCutOffAndTheBottomIsNot() {
        fun cutOff(box: Box) = pictures.inspect(file(shape(solid = box))).cutOff

        assertEquals(true, cutOff(Box(5, 0, 5, 5)))
        assertEquals(true, cutOff(Box(0, 5, 5, 5)))
        assertEquals(true, cutOff(Box(15, 5, 5, 5)))
        assertEquals(false, cutOff(Box(5, 15, 5, 5)))
    }

    @Test
    fun aSolidBackgroundIsReportedAndNothingIsSaidToBeCutOff() {
        val solid = pictures.inspect(file(shape(solid = Box(0, 0, 20, 20))))

        // Without a see-through background the character cannot be told from it.
        assertEquals(PictureReport(cutOff = false, seeThrough = false, animated = false), solid)
        assertEquals(true, pictures.inspect(file(shape())).seeThrough)
    }

    /** A decoder that reads the first frame, or the start, of anything, as Android does a GIF. */
    private val lenient =
        object : PictureCodec {
            override fun bounds(file: File) = PictureSize(20, 20)

            override fun decode(
                file: File,
                sample: Int,
            ) = MadeUpCodec().decode(this@PictureImportTest.file(shape()), sample)
        }

    private fun assertCutShort(bytes: ByteArray) {
        val pictures = PictureImport(File(root, "files"), lenient)
        assertThrows(PictureRejectedException::class.java) { pictures.inspect(file(bytes)) }
        assertThrows(PictureRejectedException::class.java) {
            pictures.save(file(bytes), PACK_FOLDER, "started")
        }
        assertEquals(emptyList<String>(), stored())
    }

    @Test
    fun aGifCutOffInALaterFrameIsRefused() {
        val gif = twoFrameGif()

        // In the second frame's data, in its header, and in the first frame's data.
        listOf(3, 12, 18).forEach { assertCutShort(gif.copyOf(gif.size - it)) }
    }

    @Test
    fun aGifThatEndsAfterAWholeBlockIsTaken() {
        val gif = twoFrameGif()
        val pictures = PictureImport(File(root, "files"), lenient)

        assertEquals(true, pictures.inspect(file(gif.copyOf(gif.size - 1))).animated)
    }

    @Test
    fun aWebpShorterThanItSaysIsRefused() {
        val whole = webp(flags = 0x02)

        assertCutShort(whole.copyOf(whole.size - 9))
    }

    @Test
    fun anAnimatedFileIsKeptWithItsFirstFrame() {
        val gif = twoFrameGif()
        val codec =
            object : PictureCodec {
                override fun bounds(file: File) = PictureSize(20, 20)

                override fun decode(
                    file: File,
                    sample: Int,
                ) = MadeUpCodec().decode(this@PictureImportTest.file(shape()), sample)
            }
        val saved =
            PictureImport(File(root, "files"), codec).save(file(gif), PACK_FOLDER, "started")

        assertArrayEquals(gif, File(root, "files/${saved.file}").readBytes())
        assertEquals("0,0,20,20 20x20", drawn(saved.stillFile))
        assertEquals("$PACK_FOLDER/started.gif", saved.file)
        assertEquals(true, saved.animated)
    }

    /** An animated picture whose still has the box of [drawing]. */
    private fun animated(
        drawing: ByteArray = shape(),
        afterStill: (File) -> Unit = {},
    ) {
        val codec =
            object : PictureCodec {
                override fun bounds(file: File) = PictureSize(20, 20)

                override fun decode(
                    file: File,
                    sample: Int,
                ): Raster? {
                    val raster = MadeUpCodec().decode(this@PictureImportTest.file(drawing), sample)
                    return raster?.let {
                        object : Raster by it {
                            override fun writeWebp(
                                box: Box,
                                size: PictureSize,
                                target: File,
                            ) {
                                target.writeText(PictureRules.scan(it).box.toString())
                                afterStill(file)
                            }
                        }
                    }
                }
            }
        PictureImport(File(root, "files"), codec)
            .save(file(twoFrameGif()), PACK_FOLDER, "started")
    }

    private fun contents() =
        File(root, "files").walk().filter { it.isFile }.associate { it.name to it.readText() }

    @Test
    fun anAnimatedPictureIsReplacedWithItsStill() {
        animated()
        val old = contents()

        animated(shape(solid = Box(1, 1, 2, 2)))

        assertEquals(old.keys, contents().keys)
        assertEquals(Box(1, 1, 2, 2).toString(), contents()["started_still.webp"])
    }

    @Test
    fun aFailedReplacementLeavesTheOldAnimationAndItsStill() {
        animated()
        val old = contents()

        // The still is written, then the large file cannot be copied.
        assertThrows(java.io.IOException::class.java) {
            animated(shape(solid = Box(1, 1, 2, 2))) { it.delete() }
        }

        assertEquals(old, contents())
    }

    @Test
    fun aFailedSecondRenamePutsTheOldStillBack() {
        animated()
        val still = contents()["started_still.webp"]
        // A folder with something in it cannot be renamed over.
        val gif = File(root, "files/$PACK_FOLDER/started.gif")
        gif.delete()
        File(gif, "in the way").apply { parentFile?.mkdirs() }.writeText("x")

        assertThrows(java.io.IOException::class.java) { animated(shape(solid = Box(1, 1, 2, 2))) }

        assertEquals(mapOf("started_still.webp" to still, "in the way" to "x"), contents())
    }

    @Test
    fun leftoversOfAKilledSaveAreRemoved() {
        val folder = File(root, "files/$PACK_FOLDER").apply { mkdirs() }
        listOf(".new-1.tmp", ".old-1.tmp").forEach { File(folder, it).writeText("x") }

        save(shape())

        assertEquals(listOf("started.webp"), stored())
    }

    @Test
    fun inspectRefusesAnEmptyPicture() {
        assertThrows(PictureRejectedException::class.java) {
            pictures.inspect(file(shape(solid = null)))
        }
    }

    @Test
    fun whatIsNotAUsablePictureLeavesNothing() {
        listOf(
            "not a picture at all, just text that goes on".toByteArray(),
            shape(solid = null),
            shape(20_000, 1, null, carried = 0),
            shape(9_000, 9_000, null, carried = 0),
            shape(carried = 3, solid = null),
        ).forEach {
            assertThrows(PictureRejectedException::class.java) { save(it) }
        }
        assertEquals(emptyList<String>(), stored())
    }

    @Test
    fun aHalfWrittenPictureIsRemovedAndTheOldOneStays() {
        val saved = save(shape())
        val failing =
            object : PictureCodec by codec {
                override fun decode(
                    file: File,
                    sample: Int,
                ): Raster? {
                    val raster = codec.decode(file, sample) ?: return null
                    return object : Raster by raster {
                        override fun writeWebp(
                            box: Box,
                            size: PictureSize,
                            target: File,
                        ) {
                            target.writeText("half")
                            throw java.io.IOException("disk full")
                        }
                    }
                }
            }

        assertThrows(java.io.IOException::class.java) {
            PictureImport(File(root, "files"), failing).save(file(shape()), PACK_FOLDER, "started")
        }
        assertEquals(listOf("started.webp"), stored())
        assertEquals("5,5,10,10 10x10", drawn(saved.file))
    }

    @Test
    fun onlyAPackFolderAndAPlainNameAreTaken() {
        listOf(PACK_FOLDER to "../x", "packs/../x" to "a", "elsewhere" to "a").forEach { (folder, name) ->
            assertThrows(IllegalArgumentException::class.java) {
                pictures.save(file(shape()), folder, name)
            }
        }
    }
}
