package app.dailybacklog.nativekit.module

import android.content.ActivityNotFoundException
import org.junit.Assert.assertEquals
import org.junit.Test

class SettingsFallbackTest {
    private var fallbacks = 0

    @Test
    fun aMissingOrProtectedPageOpensTheFallback() {
        listOf(ActivityNotFoundException(), SecurityException()).forEach { refusal ->
            openOrElse({ throw refusal }, { fallbacks++ })
        }

        assertEquals(2, fallbacks)
    }

    @Test
    fun aPageThatOpensNeedsNoFallback() {
        openOrElse({}, { fallbacks++ })

        assertEquals(0, fallbacks)
    }
}
