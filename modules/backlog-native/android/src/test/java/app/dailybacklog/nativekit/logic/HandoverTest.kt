package app.dailybacklog.nativekit.logic

import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.ZoneOffset

/** 2026-12-31T14:10Z, the moment the TypeScript payloads were written for. */
private const val AT = 1_798_726_200_000L
private const val DAY = "2026-12-31"
private const val PACK = "00000000-0000-4000-8000-0000000000f1"

private fun uuid(n: Int) = "00000000-0000-4000-8000-" + n.toString().padStart(12, '0')

private fun actionId(n: Int) = "00000000-0000-4000-8000-0000000000a$n"

/**
 * The hand-over with TypeScript (tests/adapters/native/handover.test.ts). The payloads are exactly
 * what the TypeScript publisher sends, and the answers are exactly what it is tested to read.
 */
class HandoverTest {
    private val time = PhoneTime(AT, ZoneOffset.UTC)
    private val firstJson = sharedFixture("publish-payload.json")
    private val first = BridgeJson.readPublish(firstJson.toString())
    private val secondJson = sharedFixture("publish-after-taps.json")
    private val second = BridgeJson.readPublish(secondJson.toString())

    private fun assertSameJson(
        expected: JSONObject,
        actual: String,
    ) = assertEquals(plain(expected), plain(JSONObject(actual)))

    /** JSON as maps and lists; Android's org.json, which the tests compile against, cannot compare. */
    private fun plain(value: Any?): Any? =
        when (value) {
            is JSONObject -> value.keys().asSequence().associateWith { plain(value.get(it)) }
            is JSONArray -> (0 until value.length()).map { plain(value.get(it)) }
            is Int -> value.toLong()
            JSONObject.NULL -> null
            else -> value
        }

    @Test
    fun everyAlarmOfTheTypeScriptPayloadIsReadFieldForField() {
        listOf(firstJson to first, secondJson to second).forEach { (json, payload) ->
            val sent = json.getJSONArray("alarms")

            assertEquals(sent.length(), payload.alarms.size)
            payload.alarms.forEachIndexed { index, plan ->
                val written = JSONObject(AlarmJson.write(Alarm(plan, AlarmState.ARMED)))
                written.remove("rung")
                written.remove("rungAt")
                assertSameJson(sent.getJSONObject(index), written.toString())
            }
        }
        assertEquals(33, first.alarms.size)
        assertEquals(1L, first.storeSeq)
        assertEquals(emptyList<String>(), first.ackActionIds)
        assertEquals(5L, second.seenActionSeq)
        assertEquals((1..5).map(::actionId), second.ackActionIds)
        assertEquals(AlarmStyleChoice.ALARM_CLOCK, first.alarmStyle)
    }

    @Test
    fun theWidgetRowsAreReadAsSent() {
        listOf(first, second).forEach { payload ->
            val sent = JSONObject(payload.snapshotJson).getJSONArray("days")
            val snapshot = SnapshotJson.read(payload.snapshotJson)

            assertEquals(8, snapshot.days.size)
            snapshot.days.forEachIndexed { index, day ->
                val rows = sent.getJSONObject(index).getJSONArray("rows")
                assertEquals(rows.length(), day.rows.size)
                day.rows.forEachIndexed { at, row ->
                    val json = rows.getJSONObject(at)
                    assertEquals(json.getString("taskId"), row.taskId)
                    assertEquals(json.getInt("order"), row.order)
                    assertEquals(json.getString("title"), row.title)
                    assertEquals(json.getString("meta"), row.meta)
                    assertEquals(json.getBoolean("done"), row.done)
                    assertEquals(json.stringOrNull("time"), row.time)
                    assertEquals(json.getString("lateLine"), row.lateLine)
                }
            }
        }
        val shown = SnapshotJson.read(first.snapshotJson).days.first().rows
        assertEquals((1..5).map(::uuid), shown.map { it.taskId })
        assertEquals("Ask the \"corner\" café about Friday’s bread", shown[2].title)
        val hidden = SnapshotJson.read(second.snapshotJson)
        assertTrue(hidden.hideNames)
        assertTrue(hidden.days.flatMap { it.rows }.all { it.title == "" && it.meta == "" })
    }

    @Test
    fun theSoundsAreReadAsSent() {
        val crew = requireNotNull(SoundJson.readSettings(first.soundsJson))
        val file = requireNotNull(SoundJson.readSettings(second.soundsJson))
        val hash = "c".repeat(64)
        val stored = Sound.Stored(PACK, hash, "packs/$PACK/sounds/$hash.wav")

        assertTrue(crew.on)
        assertEquals(CharacterState.entries.associateWith { Sound.Crew(it) }, crew.byState)
        assertEquals(CharacterState.entries.associateWith { stored }, file.byState)
        // The same object is what `SoundTools.play` sends, with the version added.
        val one = JSONObject(second.soundsJson).getJSONObject("byState").getJSONObject("started")
        assertEquals(stored, SoundJson.readSound(one.put("version", 1).toString()))
    }

    /** The first publish, three reminders rung, then a tap of each kind. */
    private fun tapped(): Pair<List<RecordedAction>, List<Alarm>> {
        val empty = NativeState(emptyList(), null, emptyList())
        var alarms = AlarmRules.publish(empty, first, time).alarms
        val actions = mutableListOf<RecordedAction>()

        fun apply(decision: ActionDecision?) {
            val changed = requireNotNull(decision).alarms.associateBy { it.plan.id }
            alarms = alarms.filterNot { it.plan.id in changed } + changed.values
            actions += requireNotNull(decision.action).copy(seq = actions.size + 1L)
        }

        val buttons = listOf(ActionKind.SNOOZE, ActionKind.COMPLETE, ActionKind.TOMORROW)
        buttons.forEachIndexed { index, kind ->
            val taskId = uuid(index + 1)
            val own = alarms.single { it.plan.taskId == taskId }
            alarms = alarms - own + AlarmRules.fired(own, AT)
            val action =
                RecordedAction(
                    actionId(index + 1),
                    0,
                    kind,
                    taskId,
                    AT,
                    DAY,
                    ActionSource.NOTIFICATION,
                )
            apply(ActionRules.notificationTap(action, own.plan.id, alarms))
        }
        listOf(ActionKind.COMPLETE to AT, ActionKind.REOPEN to AT + 2_000).forEach { (kind, at) ->
            val id = actionId(actions.size + 1)
            val action = RecordedAction(id, 0, kind, uuid(4), at, DAY, ActionSource.WIDGET)
            apply(ActionRules.widgetTap(action, alarms, time))
        }
        return actions to alarms
    }

    @Test
    fun theTapsMadeOnThoseAlarmsAreHandedBackAsTheFixtureSays() {
        val fixture = sharedFixture("recorded-actions.json")
        val (actions, alarms) = tapped()

        assertSameJson(fixture.getJSONObject("answer"), BridgeJson.writeActions(actions))
        val armed = fixture.getJSONArray("armed").strings()
        armed.forEach { id ->
            assertEquals(AlarmState.ARMED, alarms.single { it.plan.id == id }.state)
        }
    }

    @Test
    fun thePublishThatFollowsIsAcceptedAndKeepsWhatTheTapsArmed() {
        val (actions, alarms) = tapped()

        val decision =
            AlarmRules.publish(NativeState(actions, first.storeSeq, alarms), second, time)

        assertEquals(PublishResult.OK, decision.result)
        val byId = decision.alarms.associateBy { it.plan.id }
        sharedFixture("recorded-actions.json").getJSONArray("armed").strings().forEach {
            assertEquals(AlarmState.ARMED, byId.getValue(it).state)
        }
        // Tapped reminders that are still planned do not ring again.
        assertEquals(AlarmState.SHOWN, byId.getValue("task:${uuid(1)}:${DAY}T17:30").state)
        val done = decision.alarms.filter { it.plan.taskId == uuid(2) }
        assertTrue(done.none { it.state == AlarmState.ARMED })
        assertNull(byId["task:${uuid(3)}:${DAY}T18:00"]?.takeIf { it.state == AlarmState.ARMED })
    }

    @Test
    fun aTapAfterThePayloadWasReadRefusesIt() {
        val (actions, alarms) = tapped()
        val late = action(ActionKind.COMPLETE, seq = 6, taskId = uuid(8))

        val decision =
            AlarmRules.publish(NativeState(actions + late, 1L, alarms), second, time)

        assertEquals(PublishResult.NEWER_ACTIONS, decision.result)
    }

    @Test
    fun theOtherAnswersAreTheOnesTypeScriptReads() {
        val answers = sharedFixture("native-answers.json")
        val hash = "c".repeat(64)
        val saved =
            SoundImportResult.Saved("packs/$PACK/sounds/$hash.wav", hash, SoundType.WAV, 4000, 900)
        val written =
            mapOf(
                "ok" to BridgeJson.writeResult(PublishResult.OK),
                "newer_actions" to BridgeJson.writeResult(PublishResult.NEWER_ACTIONS),
                "older_store" to BridgeJson.writeResult(PublishResult.OLDER_STORE),
                "status" to BridgeJson.writeStatus(ReminderStatus(true, false, true, false)),
                "saved" to SoundJson.writeImport(saved),
                "refused" to
                    SoundJson.writeImport(SoundImportResult.Refused(SoundProblem.TOO_LONG)),
                "played" to SoundJson.writePlayed(true),
                "stopped" to SoundJson.writeStopped(true),
            )

        assertEquals(written.keys, answers.keys().asSequence().toSet())
        written.forEach { (name, json) -> assertSameJson(answers.getJSONObject(name), json) }
    }
}
