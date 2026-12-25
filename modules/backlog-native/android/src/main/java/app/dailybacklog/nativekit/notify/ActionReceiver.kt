package app.dailybacklog.nativekit.notify

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.net.Uri
import app.dailybacklog.nativekit.R
import app.dailybacklog.nativekit.alarms.AlarmScheduler
import app.dailybacklog.nativekit.alarms.inBackground
import app.dailybacklog.nativekit.alarms.phoneTime
import app.dailybacklog.nativekit.logic.ActionDecision
import app.dailybacklog.nativekit.logic.ActionKind
import app.dailybacklog.nativekit.logic.ActionSource
import app.dailybacklog.nativekit.logic.AlarmPlan
import app.dailybacklog.nativekit.logic.ArmSteps
import app.dailybacklog.nativekit.logic.NoticeRules
import app.dailybacklog.nativekit.logic.Now
import app.dailybacklog.nativekit.logic.RecordedAction
import app.dailybacklog.nativekit.logic.SnapshotJson
import app.dailybacklog.nativekit.logic.TapSteps
import app.dailybacklog.nativekit.logic.byWire
import app.dailybacklog.nativekit.module.DrainSignal
import app.dailybacklog.nativekit.store.NativeDb
import app.dailybacklog.nativekit.store.NativeStore
import app.dailybacklog.nativekit.widget.WidgetRedraw
import java.util.UUID

private const val SCHEME = "backlog-tap"
private const val TASK_ID = "taskId"

/** One button of a reminder, on one alarm. */
private data class Tap(
    val alarmId: String,
    val kind: ActionKind,
    val taskId: String?,
) {
    val tag: String get() = taskId ?: alarmId
}

/** A reminder's button: all of it happens here, with no JavaScript and no network. */
class ActionReceiver : BroadcastReceiver() {
    override fun onReceive(
        context: Context,
        intent: Intent,
    ) {
        val data = intent.data ?: return
        val alarmId = data.schemeSpecificPart ?: return
        val kind = data.fragment ?: return
        val taskId = intent.getStringExtra(TASK_ID)
        val app = context.applicationContext
        val pending = goAsync()
        inBackground("tap", pending::finish) {
            handle(app, Tap(alarmId, byWire(kind), taskId))
        }
    }

    private fun handle(
        context: Context,
        tap: Tap,
    ) {
        val store = NativeStore(NativeDb.of(context))
        TapSteps.run(
            save = { store.notificationTap(newAction(tap), tap.alarmId) },
            show = { show(context, store, tap.tag, it) },
            drain = { DrainSignal.actionsRecorded(context) },
            // Arms the snoozed or moved reminder, then redraws the widget.
            arm = {
                ArmSteps.run(
                    arm = { AlarmScheduler.of(context).reschedule() },
                    draw = { WidgetRedraw.of(context).redraw() },
                )
            },
        )
    }

    /** Every tap gets its own id. A test reminder has no task, and its action is not saved. */
    private fun newAction(tap: Tap): RecordedAction {
        val time = phoneTime()
        return RecordedAction(
            id = UUID.randomUUID().toString(),
            seq = 0,
            kind = tap.kind,
            taskId = tap.taskId.orEmpty(),
            at = time.nowMs,
            tapDay = Now.at(time.nowMs, time.zone).day,
            from = ActionSource.NOTIFICATION,
        )
    }

    private fun show(
        context: Context,
        store: NativeStore,
        tag: String,
        decision: ActionDecision?,
    ) {
        val notifier = ReminderNotifier.of(context)
        if (decision == null) {
            notifier.dismissStale(tag)
            return
        }
        val snapshot = SnapshotJson.readOrNull(store.snapshotJson())
        val text =
            NoticeRules.confirmation(
                decision.reply,
                snapshot,
                context.getString(R.string.reminder_snoozed),
                context.getString(R.string.reminder_already_done),
            )
        notifier.confirm(tag, text)
    }

    companion object {
        /** The data URI holds the alarm and the button, so no two [android.app.PendingIntent]s collide. */
        internal fun intent(
            context: Context,
            plan: AlarmPlan,
            kind: ActionKind,
        ): Intent =
            Intent(context, ActionReceiver::class.java)
                .setData(Uri.fromParts(SCHEME, plan.id, kind.wire))
                .putExtra(TASK_ID, plan.taskId)
    }
}
