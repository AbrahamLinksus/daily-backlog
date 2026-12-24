package app.dailybacklog.nativekit.store

import org.junit.Assert.assertEquals
import org.junit.Test

class RowReadingTest {
    @Test
    fun anUnreadableRowDoesNotHideTheRowsAfterIt() {
        val rows = listOf("first", null, "last").iterator()
        var row: String? = null

        val read =
            readRows(
                next = { rows.hasNext().also { if (it) row = rows.next() } },
                read = { row },
            )

        assertEquals(listOf("first", null, "last"), read)
    }
}
