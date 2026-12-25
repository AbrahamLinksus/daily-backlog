package app.dailybacklog.nativekit.module

import app.dailybacklog.nativekit.logic.ChosenFolder
import app.dailybacklog.nativekit.logic.FakeChosenFolder
import app.dailybacklog.nativekit.logic.PackExport
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executor
import java.util.concurrent.TimeUnit

private const val SOUND = "packs/00000000-0000-4000-8000-000000000001/sounds/"

class PackCommandsTest {
    @get:Rule
    val temporary = TemporaryFolder()

    private val answers = mutableListOf<String>()

    private fun save(
        json: String,
        folders: (String) -> ChosenFolder,
    ) = PackCommands(PackExport(temporary.root, temporary.root), folders, Executor(Runnable::run))
        .export(json, "content://made.up/tree/a", "a.pack.json", { answers += "saved" }) {
            answers += it.code
        }

    private fun manifest(): String {
        val path = "$SOUND${"a".repeat(64)}.wav"
        File(temporary.root, path).apply { parentFile?.mkdirs() }.writeText("x")
        return """{"version":1,"name":"a","pictures":{},"sounds":{"started":{"file":"$path"}}}"""
    }

    @Test
    fun aSaveAnswersOnceItIsInTheChosenFolder() {
        val folder = FakeChosenFolder()
        val asked = mutableListOf<String>()

        save(manifest()) {
            asked += it
            folder
        }

        assertEquals(listOf("saved"), answers)
        assertEquals(listOf("content://made.up/tree/a"), asked)
        assertEquals(listOf("a.pack.json"), folder.names())
    }

    @Test
    fun aSaveDoesNotWaitForOtherPictureWork() {
        val release = CountDownLatch(1)
        val done = CountDownLatch(1)
        PictureCommands.queue.execute { release.await() }
        val folder = FakeChosenFolder()

        PackCommands(PackExport(temporary.root, temporary.root), { folder })
            .export(manifest(), "content://made.up/tree/a", "a.pack.json", { done.countDown() }) {}

        val saved = done.await(5, TimeUnit.SECONDS)
        release.countDown()
        assertEquals(true, saved)
    }

    @Test
    fun aFolderThatCannotBeUsedAndABadManifestAreRefused() {
        save(manifest()) { throw SecurityException("made up") }
        save("{}") { FakeChosenFolder() }

        assertEquals(listOf("ERR_PICTURE", "ERR_BAD_PAYLOAD"), answers)
    }
}
