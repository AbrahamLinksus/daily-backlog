package app.dailybacklog.nativekit.module

import app.dailybacklog.nativekit.logic.BackupFolder
import app.dailybacklog.nativekit.logic.Documents
import app.dailybacklog.nativekit.logic.FakeDocuments
import app.dailybacklog.nativekit.logic.MADE_UP_FOLDER
import app.dailybacklog.nativekit.logic.SoundWorkers
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Test
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executor

class FolderCommandsTest {
    private val documents = FakeDocuments()
    private val answers = mutableListOf<String>()

    private fun commands(
        of: Documents = documents,
        workers: SoundWorkers = SoundWorkers(1),
        limitMs: Long = 5_000,
    ) = FolderCommands(BackupFolder(of), Executor(Runnable::run), workers, limitMs)

    private val done: (String) -> Unit = { answers += it }

    @Test
    fun answersAreVersionedJson() {
        val commands = commands()

        commands.check(MADE_UP_FOLDER, done) { answers += it.code }
        commands.create(MADE_UP_FOLDER, "a.json", done) { answers += it.code }
        val address = JSONObject(answers.last()).getString("uri")
        commands.write(address, "text", { answers += "written" }) { answers += it.code }
        commands.read(address, done) { answers += it.code }
        commands.list(MADE_UP_FOLDER, done) { answers += it.code }

        assertEquals(true, JSONObject(answers[0]).getBoolean("usable"))
        assertEquals(1, JSONObject(answers[0]).getInt("version"))
        assertEquals("text", JSONObject(answers[3]).getString("text"))
        val listing = JSONObject(answers[4])
        assertEquals(true, listing.getBoolean("complete"))
        val file = listing.getJSONArray("files").getJSONObject(0)
        assertEquals("a.json", file.getString("name"))
        assertEquals(address, file.getString("uri"))

        commands.delete(address, { answers += "deleted" }) { answers += it.code }
        assertEquals("deleted", answers.last())
        assertEquals(emptyList<String>(), documents.names())
    }

    @Test
    fun aFailureIsRefused() {
        documents.gone = true

        commands().list(MADE_UP_FOLDER, done) { answers += it.code }

        assertEquals(listOf("ERR_FOLDER"), answers)
    }

    @Test
    fun aFolderThatHangsIsGivenUpAndLeavesNoThreadForMoreWork() {
        val release = CountDownLatch(1)
        val hanging =
            object : Documents by documents {
                override fun writable(folder: String): Boolean {
                    release.await()
                    return true
                }
            }
        val commands = commands(of = hanging, limitMs = 20)

        commands.check(MADE_UP_FOLDER, done) { answers += it.code }
        commands.check(MADE_UP_FOLDER, done) { answers += it.code }

        assertEquals(listOf("ERR_FOLDER", "ERR_FOLDER"), answers)
        release.countDown()
    }
}
