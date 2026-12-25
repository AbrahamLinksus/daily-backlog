package app.dailybacklog.nativekit.store

import android.database.sqlite.SQLiteDatabase
import app.dailybacklog.nativekit.logic.ActionDecision
import app.dailybacklog.nativekit.logic.ActionRules
import app.dailybacklog.nativekit.logic.ActionSource
import app.dailybacklog.nativekit.logic.Alarm
import app.dailybacklog.nativekit.logic.AlarmRules
import app.dailybacklog.nativekit.logic.AlarmStyleChoice
import app.dailybacklog.nativekit.logic.NativeState
import app.dailybacklog.nativekit.logic.Now
import app.dailybacklog.nativekit.logic.PhoneTime
import app.dailybacklog.nativekit.logic.PublishDecision
import app.dailybacklog.nativekit.logic.PublishPayload
import app.dailybacklog.nativekit.logic.PublishResult
import app.dailybacklog.nativekit.logic.RecordedAction
import app.dailybacklog.nativekit.logic.Schedule
import app.dailybacklog.nativekit.logic.ScheduleRules
import app.dailybacklog.nativekit.logic.UndoChange
import app.dailybacklog.nativekit.logic.WidgetRules
import app.dailybacklog.nativekit.logic.WidgetState
import app.dailybacklog.nativekit.logic.byWire
import app.dailybacklog.nativekit.logic.readIds
import app.dailybacklog.nativekit.logic.writeIds

private const val ARMED = "armed"
private const val SNAPSHOT = "snapshot"
private const val SOUNDS = "sounds"
private const val STORE_SEQ = "store_seq"
private const val STYLE = "style"

/** A tap on a widget tick. [drawnDone] is the tick the owner saw. */
data class WidgetTap(
    val id: String,
    val taskId: String,
    val drawnDone: Boolean,
)

/** Reads the rows a rule needs, asks the rule, and writes its answer in the same transaction. */
class NativeStore(
    private val db: NativeDb,
) {
    fun actions(): List<RecordedAction> = db.write { it.actions() }

    fun alarms(): List<Alarm> = db.write { it.alarms() }

    fun snapshotJson(): String? = db.write { it.value(SNAPSHOT) }

    /** One transaction, so a publish cannot fall between the three reads. */
    fun widgetState(): WidgetState = db.write { it.widgetState() }

    fun soundsJson(): String? = db.write { it.value(SOUNDS) }

    fun alarmStyle(): AlarmStyleChoice =
        db.write { rows -> rows.value(STYLE)?.let { byWire<AlarmStyleChoice>(it) } }
            ?: AlarmStyleChoice.ALARM_CLOCK

    /** Saves a single alarm, for the test reminder. */
    fun save(alarm: Alarm) = db.write { it.putAlarm(alarm) }

    /** Marks an armed alarm shown and returns it; null if it must not ring. */
    fun fire(
        alarmId: String,
        time: PhoneTime,
    ): Alarm? =
        db.write { rows ->
            val alarm = rows.alarms().firstOrNull { it.plan.id == alarmId }
            alarm?.let { ScheduleRules.ring(it, time) }?.also(rows::putAlarm)
        }

    /** Reads afresh what to arm, and saves every id Android may hold while that happens. */
    fun schedule(time: PhoneTime): Schedule =
        db.write { rows ->
            val armedBefore = rows.value(ARMED)?.let(::readIds).orEmpty()
            ScheduleRules.schedule(rows.alarms(), armedBefore, time).also {
                rows.putValue(ARMED, writeIds(it.beforeArming))
            }
        }

    /** Remembers what Android holds, so that a later pass can cancel it. */
    fun saveArmed(ids: List<String>) = db.write { it.putValue(ARMED, writeIds(ids)) }

    fun publish(
        payload: PublishPayload,
        time: PhoneTime,
    ): PublishDecision =
        db.write { rows ->
            val state =
                NativeState(
                    rows.actions(),
                    rows.value(STORE_SEQ)?.toLong(),
                    rows.alarms(),
                    rows.undoTimes(),
                )
            AlarmRules.publish(state, payload, time).also {
                if (it.result == PublishResult.OK) rows.accept(payload, it)
            }
        }

    /** Null: nothing changes. */
    fun widgetTap(
        tap: WidgetTap,
        time: PhoneTime,
    ): ActionDecision? =
        db.write { rows ->
            val now = Now.at(time.nowMs, time.zone)
            val state = rows.widgetState()
            val row = state.model(now).rows.firstOrNull { it.taskId == tap.taskId }
            val until = state.undo[tap.taskId]
            WidgetRules.tickKind(tap.drawnDone, row, until, time.nowMs)?.let { kind ->
                val action =
                    RecordedAction(
                        id = tap.id,
                        seq = 0,
                        kind = kind,
                        taskId = tap.taskId,
                        at = time.nowMs,
                        tapDay = now.day,
                        from = ActionSource.WIDGET,
                    )
                ActionRules.widgetTap(action, rows.alarms(), time).also { rows.record(it) }
            }
        }

    /** Null: the tap is ignored. */
    fun notificationTap(
        action: RecordedAction,
        alarmId: String,
    ): ActionDecision? =
        db.write { rows ->
            val state = rows.widgetState()
            val done = state.isDone(action.taskId)
            val calledOff = state.isCalledOff(action.tapDay)
            ActionRules
                .notificationTap(action, alarmId, rows.alarms(), done, calledOff)
                ?.also { rows.record(it) }
        }

    private fun SQLiteDatabase.widgetState(): WidgetState =
        WidgetState(value(SNAPSHOT), actions(), undoTimes())

    private fun SQLiteDatabase.accept(
        payload: PublishPayload,
        decision: PublishDecision,
    ) {
        deleteActions(payload.ackActionIds)
        replaceAlarms(decision.alarms)
        putValue(SNAPSHOT, payload.snapshotJson)
        putValue(SOUNDS, payload.soundsJson)
        putValue(STORE_SEQ, payload.storeSeq.toString())
        putValue(STYLE, payload.alarmStyle.wire)
    }

    private fun SQLiteDatabase.record(decision: ActionDecision) {
        decision.action?.let {
            deleteExpiredUndo(it.at)
            insertAction(it)
        }
        decision.alarms.forEach(::putAlarm)
        when (val undo = decision.undo) {
            is UndoChange.Start -> putUndo(undo.taskId, undo.untilMs)
            is UndoChange.Clear -> deleteUndo(undo.taskId)
            UndoChange.None -> Unit
        }
    }
}
