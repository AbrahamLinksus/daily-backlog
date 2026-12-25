package app.dailybacklog.nativekit.logic

import org.json.JSONArray
import org.json.JSONObject

/** The JSON text that crosses the module boundary for `publish` and `readActions`. */
object BridgeJson {
    fun readPublish(text: String): PublishPayload =
        reading {
            val json = JSONObject(text)
            json.requireVersion()
            PublishPayload(
                storeSeq = json.getLong("storeSeq"),
                seenActionSeq = json.getLong("seenActionSeq"),
                ackActionIds = json.getJSONArray("ackActionIds").strings(),
                alarms = json.getJSONArray("alarms").mapObjects(AlarmJson::readPlan),
                quietPast = json.getBoolean("quietPast"),
                alarmStyle = byWire(json.getString("alarmStyle")),
                // Checked here, so a broken one never replaces a good one.
                snapshotJson =
                    json.getJSONObject("snapshot").toString().also { SnapshotJson.read(it) },
                soundsJson = json.getJSONObject("sounds").toString(),
            )
        }

    /** The test reminder's plan: an [AlarmPlan] with the payload version. */
    fun readTestPlan(text: String): AlarmPlan =
        reading {
            val json = JSONObject(text)
            json.requireVersion()
            AlarmJson.readPlan(json)
        }

    fun writeResult(result: PublishResult): String =
        JSONObject()
            .put("version", PayloadVersion.CURRENT)
            .put("result", result.wire)
            .toString()

    /** The answer of `WidgetHost.canPin` and `requestPin`. */
    fun writePinned(asked: Boolean): String =
        JSONObject()
            .put("version", PayloadVersion.CURRENT)
            .put("value", asked)
            .toString()

    fun writeStatus(status: ReminderStatus): String =
        JSONObject()
            .put("version", PayloadVersion.CURRENT)
            .put("notifications", status.notifications)
            .put("channelOn", status.channelOn)
            .put("exactAlarms", status.exactAlarms)
            .put("batteryUnrestricted", status.batteryUnrestricted)
            .toString()

    /** [seq] is the highest one in [actions], 0 when there is none. */
    fun writeActions(actions: List<RecordedAction>): String {
        val list = JSONArray()
        actions.forEach {
            list.put(
                JSONObject()
                    .put("id", it.id)
                    .put("seq", it.seq)
                    .put("kind", it.kind.wire)
                    .put("taskId", it.taskId)
                    .put("at", it.at)
                    .put("tapDay", it.tapDay)
                    .put("from", it.from.wire),
            )
        }
        return JSONObject()
            .put("version", PayloadVersion.CURRENT)
            .put("seq", actions.maxOfOrNull { it.seq } ?: 0L)
            .put("actions", list)
            .toString()
    }
}
