package app.dailybacklog.nativekit.dialogs

import android.app.Activity
import android.app.AlertDialog
import android.app.Application
import android.app.DatePickerDialog
import android.app.TimePickerDialog
import android.os.Bundle
import android.text.format.DateFormat
import app.dailybacklog.nativekit.R
import app.dailybacklog.nativekit.logic.DateRequest
import app.dailybacklog.nativekit.logic.DialogTurn
import app.dailybacklog.nativekit.logic.PickerRules
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId

/**
 * Android's own date and time dialogs over [activity]. Call on the main thread. Only the OK
 * button chooses: Cancel, back, a tap outside and the activity going away all answer null.
 */
internal class PickerDialogs(
    private val activity: Activity,
) {
    fun date(
        request: DateRequest,
        turn: DialogTurn,
    ) {
        val day = PickerRules.openingDay(request.start, request.min, LocalDate.now())
        val dialog =
            DatePickerDialog(
                activity,
                R.style.BacklogPicker,
                { _, year, month, date ->
                    turn.answer(PickerRules.chosenDay(year, month, date, request.min))
                },
                day.year,
                day.monthValue - 1,
                day.dayOfMonth,
            )
        request.min?.let {
            dialog.datePicker.minDate = PickerRules.firstMoment(it, ZoneId.systemDefault())
        }
        show(dialog, turn)
    }

    fun time(
        start: LocalTime?,
        turn: DialogTurn,
    ) {
        val time = start ?: LocalTime.now()
        val dialog =
            TimePickerDialog(
                activity,
                R.style.BacklogPicker,
                { _, hour, minute -> turn.answer(PickerRules.clockText(hour, minute)) },
                time.hour,
                time.minute,
                DateFormat.is24HourFormat(activity),
            )
        show(dialog, turn)
    }

    /** A destroyed activity takes its window with it and tells no dialog listener. */
    private fun show(
        dialog: AlertDialog,
        turn: DialogTurn,
    ) {
        val watcher = OnDestroyed(activity) { turn.answer(null) }
        turn.onClose {
            activity.application.unregisterActivityLifecycleCallbacks(watcher)
            dialog.dismiss()
        }
        activity.application.registerActivityLifecycleCallbacks(watcher)
        dialog.setCanceledOnTouchOutside(true)
        // Comes after the OK button's own listener, so it answers only if nothing was chosen.
        dialog.setOnDismissListener { turn.answer(null) }
        dialog.show()
    }
}

private class OnDestroyed(
    private val watched: Activity,
    private val gone: () -> Unit,
) : Application.ActivityLifecycleCallbacks {
    override fun onActivityDestroyed(activity: Activity) {
        if (activity === watched) gone()
    }

    override fun onActivityCreated(
        activity: Activity,
        savedInstanceState: Bundle?,
    ) = Unit

    override fun onActivityStarted(activity: Activity) = Unit

    override fun onActivityResumed(activity: Activity) = Unit

    override fun onActivityPaused(activity: Activity) = Unit

    override fun onActivityStopped(activity: Activity) = Unit

    override fun onActivitySaveInstanceState(
        activity: Activity,
        outState: Bundle,
    ) = Unit
}
