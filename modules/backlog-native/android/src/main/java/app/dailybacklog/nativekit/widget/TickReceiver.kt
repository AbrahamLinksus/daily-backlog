package app.dailybacklog.nativekit.widget

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import app.dailybacklog.nativekit.alarms.AlarmScheduler
import app.dailybacklog.nativekit.alarms.inBackground
import app.dailybacklog.nativekit.alarms.phoneTime
import app.dailybacklog.nativekit.logic.ModelRow
import app.dailybacklog.nativekit.logic.TickSteps
import app.dailybacklog.nativekit.logic.UndoChange
import app.dailybacklog.nativekit.module.DrainSignal
import app.dailybacklog.nativekit.store.NativeDb
import app.dailybacklog.nativekit.store.NativeStore
import app.dailybacklog.nativekit.store.WidgetTap
import java.util.UUID

private const val DONE = "done"
private const val OPEN = "open"

/** A tick on the widget: all of it happens here, with no JavaScript and no network. */
class TickReceiver : BroadcastReceiver() {
    override fun onReceive(
        context: Context,
        intent: Intent,
    ) {
        val data = intent.data ?: return
        val taskId = data.schemeSpecificPart ?: return
        val drawnDone = data.fragment == DONE
        val app = context.applicationContext
        val pending = goAsync()
        inBackground("tick", pending::finish) {
            handle(app, WidgetTap(UUID.randomUUID().toString(), taskId, drawnDone))
        }
    }

    private fun handle(
        context: Context,
        tap: WidgetTap,
    ) {
        val store = NativeStore(NativeDb.of(context))
        TickSteps.run(
            save = { store.widgetTap(tap, phoneTime()) },
            draw = { WidgetRedraw.of(context).redraw() },
            arm = { arm(context, it.undo) },
            drain = { DrainSignal.actionsRecorded(context) },
        )
    }

    /** The row settles when the undo time ends; the task's reminder is dropped or comes back. */
    private fun arm(
        context: Context,
        undo: UndoChange,
    ) {
        try {
            if (undo is UndoChange.Start) {
                WidgetAlarms.of(context).undoEnds(undo.taskId, undo.untilMs)
            }
        } finally {
            AlarmScheduler.of(context).reschedule()
        }
    }

    companion object {
        internal const val SCHEME = "backlog-tick"

        internal fun drawn(row: ModelRow): String = if (row.done) DONE else OPEN
    }
}
