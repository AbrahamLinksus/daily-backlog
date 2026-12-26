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

    private fun remove(
        address: String,
        call: FolderCall = FolderCall(),
    ) = folder.remove(MADE_UP_FOLDER, address, NAME, call)

    private fun fails(work: () -> Unit) {
        assertThrows(IOException::class.java) { work() }
    }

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
        assertTrue(clock in 20_000L..25_000L)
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

        assertThrows(IOException::class.java) { remove(address) }
    }

    @Test
    fun aFileTooLargeToBeABackupIsNotRead() {
        val address = documents.add(NAME, "x".repeat(10 * 1024 * 1024 + 1))

        assertThrows(IOException::class.java) { folder.read(address) }
    }

    @Test
    fun aFileRenamedSinceItWasListedIsNotRemoved() {
        val address = documents.add(NAME, "x")
        documents.rename(address, "keep this.json")

        fails { remove(address) }

        assertEquals(listOf("keep this.json"), documents.names())
    }

    @Test
    fun aFolderNowAtTheAddressIsNotRemoved() {
        val address = documents.add(NAME)
        documents.turnIntoFolder(address)

        fails { remove(address) }

        assertEquals(0, documents.deletes)
    }

    @Test
    fun aFileThatCannotBeLookedUpIsNotRemoved() {
        val address = documents.add(NAME)
        documents.cannotTellName = true

        fails { remove(address) }

        assertEquals(0, documents.deletes)
    }

    @Test
    fun aFileThatIsAlreadyGoneCountsAsRemoved() {
        val address = documents.add(NAME)
        documents.vanish(address)

        remove(address)

        assertEquals(0, documents.deletes)
    }

    @Test
    fun aFileMissingFromAnIncompleteListingIsNotTakenAsGone() {
        documents.add("a")
        val address = documents.add(NAME)
        documents.cannotTellName = true
        documents.saysItFailed = true
        documents.vanish(address)

        fails { remove(address) }
    }

    @Test
    fun aNewFileOfUnknownSizeWithSomethingInItIsKept() {
        documents.renamesTo = NAME.uppercase()
        documents.sizeUnknown = true
        documents.createsWith = "theirs"

        fails { folder.create(MADE_UP_FOLDER, NAME) }

        assertEquals(listOf("theirs"), documents.texts())
    }

    @Test
    fun aFileHandedBackAsNewWithSomethingInItIsNotTaken() {
        documents.createsWith = "theirs"

        fails { folder.create(MADE_UP_FOLDER, NAME) }

        assertEquals(listOf("theirs"), documents.texts())
    }

    @Test
    fun slowAnswersStillEndAsAnIncompleteListingInTime() {
        documents.add("a")
        documents.loadingAnswers = Int.MAX_VALUE
        documents.onWritable = { clock += 12_000 }
        documents.onPage = { clock += 12_000 }

        assertFalse(list().complete)

        assertTrue(clock < 30_000)
    }
}
