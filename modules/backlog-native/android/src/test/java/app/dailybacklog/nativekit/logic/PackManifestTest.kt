package app.dailybacklog.nativekit.logic

import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Test

/** The manifest TypeScript sends, as tests/adapters/native/pictureTools.test.ts checks it. */
class PackManifestTest {
    private val fixture = sharedFixture("pack-manifest.json")
    private val folder = "packs/00000000-0000-4000-8000-000000000001"

    @Test
    fun theSharedManifestIsRead() {
        val expected =
            PackManifest(
                "Shapes",
                mapOf(CharacterState.STARTED to ManifestPicture("$folder/started.webp", true)),
                mapOf(CharacterState.ALL_DONE to "$folder/sounds/${"a".repeat(64)}.wav"),
            )

        assertEquals(expected, PictureJson.readManifest(fixture.toString()))
    }

    @Test
    fun aManifestThatCannotBeReadIsRefused() {
        listOf(
            "not json",
            """{"version":2,"name":"a","pictures":{},"sounds":{}}""",
            """{"version":1,"pictures":{},"sounds":{}}""",
            """{"version":1,"name":"a","pictures":{"started":{"mirror":true}},"sounds":{}}""",
            """{"version":1,"name":"a","pictures":{},"sounds":{"started":5}}""",
        ).forEach {
            assertThrows(it, PayloadException::class.java) { PictureJson.readManifest(it) }
        }
    }
}
