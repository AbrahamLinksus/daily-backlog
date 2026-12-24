package app.dailybacklog.nativekit.store

import android.content.ContentValues
import android.database.Cursor
import android.database.sqlite.SQLiteDatabase
import app.dailybacklog.nativekit.logic.Alarm
import app.dailybacklog.nativekit.logic.AlarmJson
import app.dailybacklog.nativekit.logic.AlarmWhen
import app.dailybacklog.nativekit.logic.RecordedAction
import app.dailybacklog.nativekit.logic.byWire

/* Rows in and out of the four tables. Every call runs inside the caller's transaction. */

private fun <T> SQLiteDatabase.rows(
    sql: String,
    read: (Cursor) -> T,
): List<T> =
    rawQuery(sql, null).use { cursor ->
        readRows(cursor::moveToNext) { read(cursor) }
    }

internal fun SQLiteDatabase.actions(): List<RecordedAction> =
    rows("SELECT id, seq, kind, task_id, at, tap_day, source FROM actions ORDER BY seq") {
        RecordedAction(
            id = it.getString(0),
            seq = it.getLong(1),
            kind = byWire(it.getString(2)),
            taskId = it.getString(3),
            at = it.getLong(4),
            tapDay = it.getString(5),
            from = byWire(it.getString(6)),
        )
    }

internal fun SQLiteDatabase.insertAction(action: RecordedAction) {
    val values =
        ContentValues().apply {
            put("id", action.id)
            put("kind", action.kind.wire)
            put("task_id", action.taskId)
            put("at", action.at)
            put("tap_day", action.tapDay)
            put("source", action.from.wire)
        }
    insertOrThrow("actions", null, values)
}

internal fun SQLiteDatabase.deleteActions(ids: List<String>) {
    ids.forEach { delete("actions", "id = ?", arrayOf(it)) }
}

internal fun SQLiteDatabase.alarms(): List<Alarm> =
    rows("SELECT payload_json, state FROM alarms") {
        AlarmJson.readOrNull(it.getString(0), it.getString(1))
    }.filterNotNull()

internal fun SQLiteDatabase.putAlarm(alarm: Alarm) {
    val due = alarm.plan.due
    val values =
        ContentValues().apply {
            put("id", alarm.plan.id)
            put("kind", alarm.plan.kind.wire)
            put("task_id", alarm.plan.taskId)
            put("wall", (due as? AlarmWhen.Wall)?.wall)
            put("epoch_ms", (due as? AlarmWhen.Epoch)?.epochMs)
            put("payload_json", AlarmJson.write(alarm))
            put("state", alarm.state.wire)
        }
    replaceOrThrow("alarms", null, values)
}

internal fun SQLiteDatabase.replaceAlarms(alarms: List<Alarm>) {
    delete("alarms", null, null)
    alarms.forEach(::putAlarm)
}

/** Task id to the end of its undo time. */
internal fun SQLiteDatabase.undoTimes(): Map<String, Long> =
    rows("SELECT task_id, until_ms FROM undo") { it.getString(0) to it.getLong(1) }.toMap()

internal fun SQLiteDatabase.putUndo(
    taskId: String,
    untilMs: Long,
) {
    val values =
        ContentValues().apply {
            put("task_id", taskId)
            put("until_ms", untilMs)
        }
    replaceOrThrow("undo", null, values)
}

internal fun SQLiteDatabase.deleteExpiredUndo(nowMs: Long) {
    delete("undo", "until_ms <= ?", arrayOf(nowMs.toString()))
}

internal fun SQLiteDatabase.deleteUndo(taskId: String) {
    delete("undo", "task_id = ?", arrayOf(taskId))
}

internal fun SQLiteDatabase.value(key: String): String? =
    rawQuery("SELECT value FROM kv WHERE key = ?", arrayOf(key)).use {
        if (it.moveToFirst()) it.getString(0) else null
    }

internal fun SQLiteDatabase.putValue(
    key: String,
    value: String,
) {
    val values =
        ContentValues().apply {
            put("key", key)
            put("value", value)
        }
    replaceOrThrow("kv", null, values)
}
