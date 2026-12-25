package app.dailybacklog.nativekit.logic

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.IOException

private const val NAME = "backlog-2026-12-24.json"

class BackupFolderTest {
    private val documents = FakeDocuments()
    private var clock = 0L
    private val folder = BackupFolder(documents, { clock }, { clock += it })

    private fun list() = folder.list(MADE_UP_FOLDER)

    @Test
    fun aFolderThatCanBeListedAndWrittenToIsUsable() {
        assertTrue(folder.usable(MADE_UP_FOLDER))
        assertEquals(0, documents.open)
    }

    @Test
    fun aReadOnlyFolderOrOneThatFailsToListIsNot() {
        documents.readOnly = true
        assertFalse(folder.usable(MADE_UP_FOLDER))
        documents.readOnly = false
        documents.saysItFailed = true
        assertFalse(folder.usable(MADE_UP_FOLDER))
    }

    @Test
    fun aListingHasTheFilesAndNoFolder() {
        val address = documents.add(NAME)
        documents.add("backlog-2026-12-01.json", isFolder = true)

        val listing = list()

        assertEquals(listOf(FolderEntry(address, NAME, false)), listing.files)
        assertTrue(listing.complete)
    }

    @Test
    fun aListingThatIsStillLoadingIsWaitedFor() {
        documents.add("a")
        documents.add("b")
        documents.loadingAnswers = 3

        val listing = list()

        assertEquals(2, listing.files.size)
        assertTrue(listing.complete)
        assertEquals(4, documents.queries)
        assertEquals(0, documents.open)
    }

    @Test
    fun aListingThatNeverFinishesIsGivenAsIncomplete() {
        documents.add("a")
        documents.add("b")
        documents.loadingAnswers = Int.MAX_VALUE

        val listing = list()

        assertEquals(1, listing.files.size)
        assertFalse(listing.complete)
        assertEquals(20_000L, clock)
        assertEquals(0, documents.open)
    }

    @Test
    fun aListingWithAnErrorIsIncomplete() {
        documents.saysItFailed = true

        assertFalse(list().complete)
    }

    @Test
    fun aFolderThatIsGoneDoesNotLookEmpty() {
        documents.gone = true

        assertThrows(IOException::class.java) { list() }
        assertThrows(IOException::class.java) { folder.create(MADE_UP_FOLDER, NAME) }
        assertEquals(emptyList<String>(), documents.names())
    }

    @Test
    fun aNewFileHasTheNameAskedForAndIsWrittenAndRead() {
        val address = folder.create(MADE_UP_FOLDER, NAME)
        folder.write(address, "a long first text \uD83D\uDCDE")
        folder.write(address, "short")

        assertEquals("short", folder.read(address))
        assertEquals(listOf(NAME), documents.names())
        assertEquals("application/json", documents.lastType)
    }

    @Test
    fun anEmptyFileMadeUnderAnotherNameGoesAndNoOther() {
        documents.add("backlog-2026-12-24 (1).json")
        documents.renamesTo = "backlog-2026-12-24 (2).json"

        assertThrows(IOException::class.java) { folder.create(MADE_UP_FOLDER, NAME) }

        assertEquals(listOf("backlog-2026-12-24 (1).json"), documents.names())
    }

    @Test
    fun anOtherNameOfUnknownSizeOrAnUnknownNameGoesToo() {
        documents.renamesTo = "$NAME.txt"
        documents.sizeUnknown = true
        assertThrows(IOException::class.java) { folder.create(MADE_UP_FOLDER, NAME) }

        documents.cannotTellName = true
        assertThrows(IOException::class.java) { folder.create(MADE_UP_FOLDER, NAME) }

        assertEquals(emptyList<String>(), documents.names())
    }

    @Test
    fun aSecondFileOfTheSameNameIsAllowedToStand() {
        documents.add(NAME, "theirs")

        val address = folder.create(MADE_UP_FOLDER, NAME)

        assertEquals("", folder.read(address))
        assertEquals(listOf("theirs", ""), documents.texts())
    }

    @Test
    fun aRemovalTheFolderRefusesFails() {
        val address = documents.add(NAME)
        documents.refusesToDelete = true

        assertThrows(IOException::class.java) { folder.remove(address) }
    }

    @Test
    fun aFileTooLargeToBeABackupIsNotRead() {
        val address = documents.add(NAME, "x".repeat(10 * 1024 * 1024 + 1))

        assertThrows(IOException::class.java) { folder.read(address) }
    }
}
