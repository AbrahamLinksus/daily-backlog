package app.dailybacklog.nativekit.logic

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

private const val PACK = "packs/00000000-0000-4000-8000-00000000000a"

class NoticePictureTest {
    private fun model(
        file: String?,
        mirror: Boolean = false,
        state: CharacterState = CharacterState.NEARLY_THERE,
    ) = WidgetModel(
        WidgetStatus.DAY,
        "",
        state = state,
        art = WidgetArt(file, state.wire, mirror),
    )

    private val pack = NoticePicture.Pack("$PACK/a.webp", false, CharacterState.STARTED)

    @Test
    fun aPacksPictureOfTheCurrentStateIsUsedWithItsMirrorChoice() {
        val picture = NoticeRules.picture(model("$PACK/nearly_there-1.webp", mirror = true))

        val path = "$PACK/nearly_there-1.webp"
        assertEquals(NoticePicture.Pack(path, true, CharacterState.NEARLY_THERE), picture)
    }

    @Test
    fun noFileOrNoArtShowsTheCrewOfTheState() {
        val crew = NoticePicture.Crew(CharacterState.NEARLY_THERE)

        assertEquals(crew, NoticeRules.picture(model(null)))
        assertEquals(
            NoticePicture.Crew(CharacterState.NOTHING_DONE),
            NoticeRules.picture(WidgetModel(WidgetStatus.SETUP, "")),
        )
    }

    @Test
    fun aPathOfAnotherFormIsNeverTurnedIntoAFile() {
        val bad =
            listOf(
                "$PACK/../a.webp",
                "$PACK/a.png",
                "$PACK/sounds/a.webp",
                "/$PACK/a.webp",
                "file://$PACK/a.webp",
                "packs/other/a.webp",
                "$PACK/${"a".repeat(81)}.webp",
                "$PACK/.webp",
            )

        bad.forEach {
            val crew = NoticePicture.Crew(CharacterState.NEARLY_THERE)
            assertEquals(it, crew, NoticeRules.picture(model(it)))
        }
    }

    @Test
    fun aPictureIsScaledToAtMost256AndNeverEnlarged() {
        assertEquals(PictureSize(256, 128), NoticeRules.pictureSize(1000, 500))
        assertEquals(PictureSize(1, 256), NoticeRules.pictureSize(1, 4096))
        assertEquals(PictureSize(100, 80), NoticeRules.pictureSize(100, 80))
    }

    @Test
    fun aHugeOrEmptyPictureIsNotRead() {
        assertNull(NoticeRules.pictureSize(4097, 10))
        assertNull(NoticeRules.pictureSize(0, 10))
        assertEquals(false, NoticeRules.isReadable(0))
        assertEquals(false, NoticeRules.isReadable(5L * 1024 * 1024))
        assertEquals(true, NoticeRules.isReadable(200_000))
    }

    @Test
    fun aMissingDamagedOrTooLargePackPictureGivesTheCrews() {
        val failures = listOf(null, java.io.IOException(), OutOfMemoryError())

        failures.forEach { failure ->
            val heard = mutableListOf<Throwable>()
            val shown =
                NoticeRules.pictureOrFallback<String>(
                    pack,
                    fromPack = { failure?.let { throw it } },
                    fromCrew = { "crew ${it.wire}" },
                    failed = { heard += it },
                )

            assertEquals("crew started", shown)
            assertEquals(listOfNotNull(failure), heard)
        }
    }

    @Test
    fun whenTheCrewsFailsTooThereIsNoPicture() {
        val shown =
            NoticeRules.pictureOrFallback<String>(
                pack,
                fromPack = { null },
                fromCrew = { error("gone") },
                failed = {},
            )

        assertNull(shown)
    }
}
