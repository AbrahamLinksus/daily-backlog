package app.dailybacklog.nativekit.module

import android.content.Context
import android.util.Log
import app.dailybacklog.nativekit.alarms.AlarmScheduler
import app.dailybacklog.nativekit.alarms.ReminderNotices
import app.dailybacklog.nativekit.alarms.phoneTime
import app.dailybacklog.nativekit.logic.BridgeJson
import app.dailybacklog.nativekit.logic.NoticeLock
import app.dailybacklog.nativekit.logic.PayloadException
import app.dailybacklog.nativekit.logic.PublishResult
import app.dailybacklog.nativekit.logic.ScheduleRules
import app.dailybacklog.nativekit.store.NativeDb
import app.dailybacklog.nativekit.store.NativeStore
import expo.modules.kotlin.exception.CodedException

private const val TAG = "BacklogNative"

/**
 * A payload that cannot be read is refused whole: nothing is saved and no alarm changes. The
 * message never quotes the payload.
 */
internal class BadPayloadException(
    reason: String?,
) : CodedException("ERR_BAD_PAYLOAD", reason, null)

/** Reads what TypeScript sent, and turns an unreadable value into the module's error. */
internal fun <T> accepted(read: () -> T): T =
    try {
        read()
    } catch (error: PayloadException) {
        Log.e(TAG, "payload refused")
        throw BadPayloadException(error.message)
    }

/** What TypeScript asks of the reminders: each takes and gives JSON text. */
internal class ReminderCommands(
    private val store: NativeStore,
    private val scheduler: AlarmScheduler,
    private val notices: ReminderNotices,
) {
    fun readActions(): String = BridgeJson.writeActions(store.actions())

    /** Saves in one transaction, then changes what is on the phone. */
    fun publish(json: String): String {
        val payload = accepted { BridgeJson.readPublish(json) }
        val decision =
            NoticeLock.hold {
                store.publish(payload, phoneTime()).also {
                    if (it.result == PublishResult.OK) notices.cancel(it.cancelTags)
                }
            }
        if (decision.result == PublishResult.OK) scheduler.reschedule()
        return BridgeJson.writeResult(decision.result)
    }

    fun scheduleTest(json: String) {
        val plan = accepted { BridgeJson.readTestPlan(json) }
        store.save(ScheduleRules.testAlarm(plan))
        scheduler.reschedule()
    }

    companion object {
        fun of(context: Context): ReminderCommands =
            ReminderCommands(
                NativeStore(NativeDb.of(context)),
                AlarmScheduler.of(context),
                ReminderNotices.of(context),
            )
    }
}
