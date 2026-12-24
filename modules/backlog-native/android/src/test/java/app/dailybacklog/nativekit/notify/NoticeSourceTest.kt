package app.dailybacklog.nativekit.notify

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/** What only Android could run, held to its rules by reading the source. */
class NoticeSourceTest {
    private val sources =
        File(System.getProperty("user.dir") ?: ".", "src/main/java")
            .walkTopDown()
            .filter { it.extension == "kt" }
            .associate { it.name to it.readText() }

    private fun source(name: String) = requireNotNull(sources[name]) { name }

    @Test
    fun everyPendingIntentIsImmutable() {
        val call = Regex("""PendingIntent\s*\.get(Broadcast|Activity|Service)\(""")
        sources.forEach { (name, text) ->
            call.findAll(text).forEach {
                val arguments = text.drop(it.range.last).take(250)
                val flags = arguments.substringBefore("?.let")
                assertTrue(name, flags.contains("FLAG_IMMUTABLE") || flags.contains("FLAGS") ||
                    flags.contains("flags"))
            }
            assertEquals(name, false, text.contains("FLAG_MUTABLE"))
        }
        assertTrue(source("AlarmScheduler.kt").contains("FLAGS = PendingIntent.FLAG_IMMUTABLE"))
    }

    @Test
    fun aButtonsIntentIsToldApartByItsAlarmAndItsKind() {
        val receiver = source("ActionReceiver.kt")

        assertTrue(receiver.contains("Uri.fromParts(SCHEME, plan.id, kind.wire)"))
        assertTrue(receiver.contains("Intent(context, ActionReceiver::class.java)"))
    }

    @Test
    fun theReceiverSavesBeforeTheScreenAndTheDrain() {
        val receiver = source("ActionReceiver.kt")

        assertTrue(receiver.contains("save = { store.notificationTap("))
        assertTrue(receiver.contains("drain = { DrainSignal.actionsRecorded(context) }"))
    }

    @Test
    fun noKotlinUsesTheNetwork() {
        val network = Regex("""java\.net\.|okhttp|HttpURLConnection|javax\.net""")

        assertEquals(emptySet<String>(), sources.filterValues(network::containsMatchIn).keys)
    }

    @Test
    fun theModuleOffersThePermissionStatesAndTheirPages() {
        val module = source("BacklogNativeModule.kt")

        assertTrue(module.contains("""AsyncFunction("status")"""))
        assertTrue(module.contains("""AsyncFunction("openSettings")"""))
    }
}
