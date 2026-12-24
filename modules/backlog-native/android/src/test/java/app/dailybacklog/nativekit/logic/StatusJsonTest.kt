package app.dailybacklog.nativekit.logic

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Test

class StatusJsonTest {
    @Test
    fun eachPermissionIsReportedUnderItsOwnName() {
        val names = listOf("notifications", "channelOn", "exactAlarms", "batteryUnrestricted")

        names.forEach { on ->
            val status =
                ReminderStatus(
                    notifications = on == "notifications",
                    channelOn = on == "channelOn",
                    exactAlarms = on == "exactAlarms",
                    batteryUnrestricted = on == "batteryUnrestricted",
                )

            val json = JSONObject(BridgeJson.writeStatus(status))

            assertEquals(1, json.getInt("version"))
            names.forEach { assertEquals(it, it == on, json.getBoolean(it)) }
        }
    }
}
