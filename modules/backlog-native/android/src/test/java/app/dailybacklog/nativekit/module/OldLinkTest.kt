package app.dailybacklog.nativekit.module

import org.junit.Assert.assertEquals
import org.junit.Test

/** Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY and FLAG_ACTIVITY_NEW_TASK. */
private const val FROM_HISTORY = 0x00100000
private const val NEW_TASK = 0x10000000

class OldLinkTest {
    @Test
    fun aStartFromTheRecentAppsOrARebuiltScreenHandsOverAnOldLink() {
        assertEquals(true, isOldStart(restored = false, flags = NEW_TASK or FROM_HISTORY))
        assertEquals(true, isOldStart(restored = true, flags = NEW_TASK))
    }

    @Test
    fun aRealTapKeepsItsLink() {
        assertEquals(false, isOldStart(restored = false, flags = NEW_TASK))
    }
}
