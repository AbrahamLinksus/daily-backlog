package app.dailybacklog.nativekit.logic

import org.json.JSONObject
import java.time.LocalDateTime

/** One alarm plan as JSON, for the payload and for the `payload_json` column. */
object AlarmJson {
    private val CLOCK = Regex("([01][0-9]|2[0-3]):[0-5][0-9]")

    internal fun readPlan(json: JSONObject): AlarmPlan =
        AlarmPlan(
            id = json.getString("id"),
            kind = byWire(json.getString("kind")),
            taskId = json.stringOrNull("taskId"),
            due = readWhen(json.getJSONObject("when")),
            title = json.getString("title"),
            text = json.getString("text"),
            openUrl = json.getString("openUrl"),
            buttons = if (json.isNull("buttons")) null else readButtons(json.getJSONObject("buttons")),
            taskTime = json.stringOrNull("taskTime")?.also(::requireClock),
        )

    fun write(alarm: Alarm): String = writePlan(alarm.plan)
            .put("rung", alarm.rung)
            .put("rungAt", alarm.rungAt ?: JSONObject.NULL)
            .toString()

    fun read(
        text: String,
        state: AlarmState,
    ): Alarm =
        reading {
            val json = JSONObject(text)
            val rungAt = if (json.isNull("rungAt")) null else json.getLong("rungAt")
            Alarm(readPlan(json), state, json.getBoolean("rung"), rungAt)
        }

    /** Null for a row that cannot be read, so that one bad row never blocks the others. */
    fun readOrNull(
        text: String,
        state: String,
    ): Alarm? =
        try {
            read(text, byWire(state))
        } catch (_: PayloadException) {
            null
        }

    private fun requireClock(time: String) {
        if (!CLOCK.matches(time)) throw PayloadException("malformed time")
    }

    private fun readWhen(json: JSONObject): AlarmWhen {
        val wall = json.stringOrNull("wall") ?: return AlarmWhen.Epoch(json.getLong("epochMs"))
        LocalDateTime.parse(wall)
        return AlarmWhen.Wall(wall)
    }

    private fun readButtons(json: JSONObject) =
        AlarmButtons(
            done = json.getString("done"),
            snooze = json.getString("snooze"),
            tomorrow = json.getString("tomorrow"),
        )

    private fun writePlan(plan: AlarmPlan): JSONObject {
        val due =
            when (plan.due) {
                is AlarmWhen.Wall -> JSONObject().put("wall", plan.due.wall)
                is AlarmWhen.Epoch -> JSONObject().put("epochMs", plan.due.epochMs)
            }
        val buttons =
            plan.buttons?.let {
                JSONObject().put("done", it.done).put("snooze", it.snooze).put("tomorrow", it.tomorrow)
            }
        return JSONObject()
            .put("id", plan.id)
            .put("kind", plan.kind.wire)
            .put("taskId", plan.taskId ?: JSONObject.NULL)
            .put("when", due)
            .put("title", plan.title)
            .put("text", plan.text)
            .put("openUrl", plan.openUrl)
            .put("buttons", buttons ?: JSONObject.NULL)
            .put("taskTime", plan.taskTime ?: JSONObject.NULL)
    }
}
