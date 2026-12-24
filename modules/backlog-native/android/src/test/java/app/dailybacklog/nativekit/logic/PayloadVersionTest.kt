package app.dailybacklog.nativekit.logic

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class PayloadVersionTest {
    @Test
    fun isSupportedAcceptsOnlyTheCurrentVersion() {
        assertTrue(PayloadVersion.isSupported(PayloadVersion.CURRENT))
        assertFalse(PayloadVersion.isSupported(PayloadVersion.CURRENT + 1))
    }
}
