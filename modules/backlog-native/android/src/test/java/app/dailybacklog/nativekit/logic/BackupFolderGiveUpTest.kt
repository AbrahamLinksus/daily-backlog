package app.dailybacklog.nativekit.logic

import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.IOException
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import kotlin.concurrent.thread

private const val NAME = "backlog-2026-12-24.json"

/** A call that was given up, and may still be running, changes nothing. */
class BackupFolderGiveUpTest {
    private val documents = FakeDocuments()
    private val folder = BackupFolder(documents, { 0L }, {})

    private fun remove(
        address: String,
        call: FolderCall = FolderCall(),
    ) = folder.remove(MADE_UP_FOLDER, address, NAME, call)

    private fun fails(work: () -> Unit) {
        assertThrows(IOException::class.java) { work() }
    }

    /** Runs [work] while a write of [address] hangs in the open. */
    private fun whileWriteHangs(
        address: String,
        work: () -> Unit,
    ) {
        val inside = CountDownLatch(1)
        val release = CountDownLatch(1)
        documents.onOutput = {
            documents.onOutput = {}
            inside.countDown()
            release.await()
        }
        val hung = thread { folder.write(address, "old") }
        assertTrue(inside.await(5, TimeUnit.SECONDS))
        try {
            work()
        } finally {
            release.countDown()
            hung.join()
        }
    }

    @Test
    fun aCallGivenUpBeforeItOpensDoesNotEmptyTheFile() {
        val address = documents.add(NAME, "newer")
        val call = FolderCall().apply { giveUp() }

        fails { folder.write(address, "old", call) }

        assertEquals(listOf("newer"), documents.texts())
        assertEquals(0, documents.opened)
    }

    @Test
    fun aCallGivenUpInsideTheOpenWritesNothing() {
        val address = documents.add(NAME, "newer")
        val call = FolderCall()
        documents.onOutput = { call.giveUp() }

        fails { folder.write(address, "old", call) }

        assertEquals(listOf(""), documents.texts())
        assertEquals(documents.opened, documents.closed)
    }

    @Test
    fun aFileWithAWriteUnfinishedIsNotReadWrittenOrRemoved() {
        val address = documents.add(NAME, "whole")

        whileWriteHangs(address) {
            fails { folder.read(address) }
            fails { folder.write(address, "newer") }
            fails { remove(address) }
            assertEquals(0, documents.deletes)
        }

        assertEquals("old", folder.read(address))
    }

    @Test
    fun aCallGivenUpRemovesNothing() {
        val address = documents.add(NAME)
        val call = FolderCall()
        documents.onEntry = { call.giveUp() }

        fails { remove(address, call) }

        assertEquals(0, documents.deletes)
    }

    @Test
    fun aCallGivenUpMakesNoFileAndRemovesNoneItMade() {
        val call = FolderCall()
        documents.onPage = {}
        documents.renamesTo = "other"
        documents.onCreate = { call.giveUp() }

        fails { folder.create(MADE_UP_FOLDER, NAME, call) }
        fails { folder.create(MADE_UP_FOLDER, NAME, call) }

        assertEquals(listOf("other"), documents.names())
        assertEquals(0, documents.deletes)
    }

    @Test
    fun aListingGivenUpStopsAsking() {
        val call = FolderCall()
        documents.loadingAnswers = Int.MAX_VALUE
        documents.onPage = { if (documents.queries == 2) call.giveUp() }

        fails { folder.list(MADE_UP_FOLDER, call) }

        assertEquals(3, documents.queries)
        assertEquals(0, documents.open)
    }
}
