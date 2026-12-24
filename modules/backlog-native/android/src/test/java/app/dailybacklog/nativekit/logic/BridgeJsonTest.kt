package app.dailybacklog.nativekit.logic

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Test

class BridgeJsonTest {
    private val snapshot =
        sharedFixture("widget-cases.json").getJSONObject("snapshots").getJSONObject("fiveOpen")

    private val publish =
        """
        {"version":1,"storeSeq":7,"seenActionSeq":3,"ackActionIds":["a"],"quietPast":true,
         "alarmStyle":"whileIdle","snapshot":$snapshot,"sounds":{"on":true},
         "alarms":[{"id":"morning:2026-12-25","kind":"morning","taskId":null,
           "when":{"wall":"2026-12-25T08:00"},"title":"3 tasks today","text":"First: tea",
           "openUrl":"dailybacklog://today","buttons":null,"taskTime":null}]}
        """.trimIndent()

    @Test
    fun publishPayloadIsRead() {
        val payload = BridgeJson.readPublish(publish)

        assertEquals(7L, payload.storeSeq)
        assertEquals(listOf("a"), payload.ackActionIds)
        assertEquals(AlarmStyleChoice.WHILE_IDLE, payload.alarmStyle)
        assertEquals(AlarmWhen.Wall("2026-12-25T08:00"), payload.alarms.single().due)
    }

    @Test
    fun unknownVersionOrBadValueIsRefused() {
        val bad =
            listOf(
                publish.replaceFirst("\"version\":1", "\"version\":2"),
                publish.replace("whileIdle", "sometimes"),
                publish.replace("2026-12-25T08:00", "soon"),
                "{}",
            )

        bad.forEach {
            assertThrows(PayloadException::class.java) { BridgeJson.readPublish(it) }
        }
    }

    @Test
    fun storedAlarmReadsBackUnchanged() {
        val timed = Alarm(plan("a"), AlarmState.HELD, rung = true)
        val summary =
            Alarm(
                plan("b", taskId = null, taskTime = null)
                    .copy(due = AlarmWhen.Wall("2026-12-25T08:00"), buttons = null),
                AlarmState.ARMED,
            )

        listOf(timed, summary).forEach {
            assertEquals(it, AlarmJson.read(AlarmJson.write(it), it.state))
        }
    }

    @Test
    fun testPlanAndResultCarryTheVersion() {
        val plan =
            JSONObject(AlarmJson.write(Alarm(plan("a"), AlarmState.ARMED))).put("version", 1)

        assertEquals("a", BridgeJson.readTestPlan(plan.toString()).id)
        assertThrows(PayloadException::class.java) {
            BridgeJson.readTestPlan(plan.put("version", 2).toString())
        }
        val result = JSONObject(BridgeJson.writeResult(PublishResult.OLDER_STORE))
        assertEquals("older_store", result.getString("result"))
    }

    @Test
    fun aPublishWithABrokenSnapshotIsRefusedWhole() {
        val broken = publish.replace(snapshot.toString(), """{"version":1}""")

        assertThrows(PayloadException::class.java) { BridgeJson.readPublish(broken) }
    }

    @Test
    fun actionsCarryTheHighestSeq() {
        val json =
            JSONObject(
                BridgeJson.writeActions(
                    listOf(action(ActionKind.COMPLETE, 4), action(ActionKind.REOPEN, 9)),
                ),
            )

        assertEquals(9L, json.getLong("seq"))
        assertEquals("reopen", json.getJSONArray("actions").getJSONObject(1).getString("kind"))
        assertEquals(0L, JSONObject(BridgeJson.writeActions(emptyList())).getLong("seq"))
    }

    @Test
    fun alarmIdsMatchTheSharedFixture() {
        val ids = sharedFixture("alarm-ids.json")

        ids.getJSONArray("task").mapObjects {
            assertEquals(it.getString("id"), AlarmIds.task(it.getString("taskId"), it.getString("wall")))
        }
        ids.getJSONArray("snooze").mapObjects {
            val id = AlarmIds.snooze(it.getString("taskId"), it.getLong("epochMs"))
            assertEquals(it.getString("id"), id)
        }
    }

    @Test
    fun aBrokenSnapshotOrTaskTimeIsRefused() {
        val bad =
            listOf(
                publish.replace("\"connected\"", "\"connect\""),
                publish.replace("\"taskTime\":null", "\"taskTime\":\"5 PM\""),
            )

        bad.forEach {
            assertNotEquals(publish, it)
            assertThrows(PayloadException::class.java) { BridgeJson.readPublish(it) }
        }
    }

    @Test
    fun anUnreadableAlarmRowIsSkipped() {
        val row = AlarmJson.write(Alarm(plan("a"), AlarmState.ARMED))

        assertEquals("a", AlarmJson.readOrNull(row, "armed")?.plan?.id)
        assertNull(AlarmJson.readOrNull("{}", "armed"))
        assertNull(AlarmJson.readOrNull(row, "gone"))
        assertNull(AlarmJson.readOrNull(row.replace("12:00", "noon"), "armed"))
    }
}
