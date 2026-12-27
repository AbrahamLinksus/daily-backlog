package app.dailybacklog.nativekit.logic

import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

private const val HUNG = "content://cloud/tree/a"

class FolderThreadsTest {
    private val release = CountDownLatch(1)
    private val threads = FolderThreads()

    @After
    fun letThemGo() = release.countDown()

    private fun hang(address: String) = threads.start(address) { release.await() }

    @Test
    fun oneFolderTakesTwoThreadsByTheAddressOfAnyOfItsFiles() {
        assertNotNull(hang("$HUNG/document/a%2F1"))
        assertNotNull(hang("$HUNG/document/a%2F2"))

        assertNull(hang(HUNG))
    }

    @Test
    fun aHungFolderLeavesRoomForAnotherOfTheSameApp() {
        repeat(4) { hang(HUNG) }

        assertNotNull(hang("content://cloud/tree/b"))
        assertNotNull(hang("content://cloud/tree/b"))
    }

    @Test
    fun aHungAppLeavesRoomForAnotherApp() {
        listOf("a", "b", "c", "d").forEach { id -> repeat(2) { hang("content://cloud/tree/$id") } }

        assertNull(hang("content://cloud/tree/e"))
        assertNotNull(hang("content://phone/tree/a"))
    }

    @Test
    fun theThreadsAreBounded() {
        val started =
            listOf("one", "two", "three", "four").sumOf { app ->
                listOf("a", "b").sumOf { id ->
                    (1..2).count { hang("content://$app/tree/$id") != null }
                }
            }

        assertEquals(8, started)
    }

    @Test
    fun aCallThatReturnsGivesItsPlaceBack() {
        repeat(5) {
            assertEquals(it, threads.start(HUNG) { it }?.get(5, TimeUnit.SECONDS))
        }
    }
}
