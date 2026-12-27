package app.dailybacklog.nativekit.sounds

import app.dailybacklog.nativekit.logic.AlarmKind
import app.dailybacklog.nativekit.logic.AlarmPlan
import app.dailybacklog.nativekit.logic.AlarmWhen

/** A made-up reminder for [task], with no buttons. */
internal fun reminderPlan(task: String) =
    AlarmPlan(
        "task:$task",
        AlarmKind.entries.first(),
        task,
        AlarmWhen.Epoch(0),
        "Made up",
        "Made up",
        "dailybacklog://today",
        null,
        null,
    )
