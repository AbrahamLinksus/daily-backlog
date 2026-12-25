package app.dailybacklog.nativekit.widget

import android.appwidget.FakePinningManager
import android.content.ComponentName
import app.dailybacklog.nativekit.store.TestContext
import org.junit.Assert.assertEquals
import org.junit.Test

class WidgetPinTest {
    private val provider = ComponentName(TestContext(), BacklogWidgetProvider::class.java)

    private fun request(screen: FakePinningManager?) = WidgetPin(screen, provider).request()

    @Test
    fun supportIsWhatTheLauncherSaysAndAsksForNothing() {
        val screen = FakePinningManager(true, true)

        assertEquals(true, WidgetPin(screen, provider).supported())
        assertEquals(false, WidgetPin(FakePinningManager(false, true), provider).supported())
        assertEquals(0, screen.asked)
    }

    @Test
    fun supportThatCannotBeAskedIsNo() {
        assertEquals(false, WidgetPin(FakePinningManager(null, true), provider).supported())
        assertEquals(false, request(FakePinningManager(null, true)))
        assertEquals(false, WidgetPin(null, provider).supported())
    }

    @Test
    fun aLauncherThatCanAddWidgetsIsAsked() {
        val screen = FakePinningManager(true, true)

        assertEquals(true, request(screen))
        assertEquals(1, screen.asked)
    }

    @Test
    fun aLauncherThatCannotIsNotAsked() {
        val screen = FakePinningManager(false, true)

        assertEquals(false, request(screen))
        assertEquals(0, screen.asked)
    }

    @Test
    fun aRefusalAThrowAndADeviceWithoutWidgetsAllSayNo() {
        assertEquals(false, request(FakePinningManager(true, false)))
        assertEquals(false, request(FakePinningManager(true, null)))
        assertEquals(false, request(null))
    }
}
