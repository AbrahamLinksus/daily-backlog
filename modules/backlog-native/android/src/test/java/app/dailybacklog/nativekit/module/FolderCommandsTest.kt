package app.dailybacklog.nativekit.module

import app.dailybacklog.nativekit.logic.BackupFolder
import app.dailybacklog.nativekit.logic.Documents
import app.dailybacklog.nativekit.logic.FakeDocuments
import app.dailybacklog.nativekit.logic.FolderCall
import app.dailybacklog.nativekit.logic.FolderThreads
import app.dailybacklog.nativekit.logic.MADE_UP_FOLDER
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executor
import java.util.concurrent.TimeUnit

class FolderCommandsTest {
    private val documents = FakeDocuments()
    private val answers = mutableListOf<String>()

    private fun commands(
        of: Documents = documents,
        threads: FolderThreads = FolderThreads(),
        limitMs: Long = 5_000,
    ) = FolderCommands(BackupFolder(of), Executor(Runnable::run), threads, limitMs)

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

        commands.delete(MADE_UP_FOLDER, address, "a.json", { answers += "deleted" }) { answers += it.code }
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
    fun aFolderThatHangsIsGivenUpAndAnotherOneStillWorks() {
        val release = CountDownLatch(1)
        val told = CountDownLatch(2)
        val hanging =
            object : Documents by documents {
                override fun writable(
                    folder: String,
                    call: FolderCall,
                ): Boolean {
                    if (folder == MADE_UP_FOLDER) {
                        call.onGiveUp { told.countDown() }
                        release.await()
                    }
                    return true
                }
            }
        val commands = commands(of = hanging, limitMs = 100)

        repeat(5) { commands.check(MADE_UP_FOLDER, done) { answers += it.code } }
        commands.check("content://made.up.cloud/tree/b2", done) { answers += it.code }

        assertEquals(List(5) { "ERR_FOLDER" }, answers.dropLast(1))
        assertEquals(true, JSONObject(answers.last()).getBoolean("usable"))
        assertTrue(told.await(5, TimeUnit.SECONDS))
        release.countDown()
    }
}
