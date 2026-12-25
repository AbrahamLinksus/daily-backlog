package app.dailybacklog.nativekit.alarms

import android.app.AlarmManager
import android.content.Intent
import org.junit.Assert.assertEquals
import org.junit.Test
import org.w3c.dom.Element
import java.io.File
import javax.xml.parsers.DocumentBuilderFactory

private const val PACKAGE = "app.dailybacklog.nativekit.alarms"

/** The module's manifest against docs/LLD.md section 13.2 and the receivers' code. */
class ManifestTest {
    private val folder = File(System.getProperty("user.dir") ?: ".", "src/main")
    private val manifest =
        DocumentBuilderFactory
            .newInstance()
            .newDocumentBuilder()
            .parse(File(folder, "AndroidManifest.xml"))

    private fun elements(tag: String): List<Element> {
        val nodes = manifest.getElementsByTagName(tag)
        return (0 until nodes.length).map { nodes.item(it) as Element }
    }

    private fun Element.name() = getAttribute("android:name")

    @Test
    fun thePermissionsAreThoseOfTheLldAndOnlyExactAlarmsHaveALimit() {
        val found =
            elements("uses-permission").associate {
                it.name().removePrefix("android.permission.") to
                    it.getAttribute("android:maxSdkVersion")
            }

        val expected =
            listOf(
                "INTERNET",
                "POST_NOTIFICATIONS",
                "RECEIVE_BOOT_COMPLETED",
                "USE_EXACT_ALARM",
                "VIBRATE",
                "WAKE_LOCK",
            ).associateWith { "" } + ("SCHEDULE_EXACT_ALARM" to "32")
        assertEquals(expected, found)
    }

    @Test
    fun theReceiversAndTheServiceExistAndAreNotExported() {
        val components = elements("receiver") + elements("service")
        val kit = PACKAGE.removeSuffix(".alarms")

        assertEquals(
            listOf(
                "$PACKAGE.AlarmReceiver",
                "$kit.notify.ActionReceiver",
                "$kit.notify.DismissReceiver",
                "$PACKAGE.SystemEventReceiver",
                "$kit.widget.BacklogWidgetProvider",
                "$kit.widget.TickReceiver",
                "$kit.module.DrainService",
            ),
            components.map { it.name() },
        )
        components.forEach {
            assertEquals(it.name(), "false", it.getAttribute("android:exported"))
            Class.forName(it.name(), false, javaClass.classLoader)
        }
    }

    @Test
    fun theWidgetIsOfferedToTheHomeScreen() {
        val widget = elements("receiver").single { it.name().endsWith(".BacklogWidgetProvider") }

        assertEquals("", widget.getAttribute("android:enabled"))
    }

    @Test
    fun onlyTheSoundProviderIsExported() {
        val provider = elements("provider").single()

        assertEquals("app.dailybacklog.nativekit.sounds.SoundProvider", provider.name())
        assertEquals("\${applicationId}.sounds", provider.getAttribute("android:authorities"))
        assertEquals("true", provider.getAttribute("android:exported"))
        assertEquals("true", provider.getAttribute("android:grantUriPermissions"))
        Class.forName(provider.name(), false, javaClass.classLoader)
    }

    @Test
    fun everyBroadcastInTheManifestIsHandledByItsReceiver() {
        val source =
            File(folder, "java/${PACKAGE.replace('.', '/')}/SystemEventReceiver.kt").readText()
        val handled =
            mapOf(
                Intent.ACTION_BOOT_COMPLETED to "Intent.ACTION_BOOT_COMPLETED",
                Intent.ACTION_MY_PACKAGE_REPLACED to "Intent.ACTION_MY_PACKAGE_REPLACED",
                Intent.ACTION_TIME_CHANGED to "Intent.ACTION_TIME_CHANGED",
                Intent.ACTION_TIMEZONE_CHANGED to "Intent.ACTION_TIMEZONE_CHANGED",
                AlarmManager.ACTION_SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED to
                    "AlarmManager.ACTION_SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED",
            )

        val system = elements("receiver").single { it.name() == "$PACKAGE.SystemEventReceiver" }
        val actions = system.getElementsByTagName("action")
        val declared = (0 until actions.length).map { (actions.item(it) as Element).name() }

        assertEquals(handled.keys, declared.toSet())
        handled.values.forEach { assertEquals(it, true, source.contains(it)) }
    }
}
