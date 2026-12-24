package app.dailybacklog.nativekit.logic

enum class ActionKind(
    override val wire: String,
) : Wired {
    COMPLETE("complete"),
    REOPEN("reopen"),
    SNOOZE("snooze"),
    TOMORROW("tomorrow"),
}

enum class ActionSource(
    override val wire: String,
) : Wired {
    NOTIFICATION("notification"),
    WIDGET("widget"),
}

/** A tap made outside the app (docs/LLD.md section 13.1). [seq] is 0 until the database gives one. */
data class RecordedAction(
    val id: String,
    val seq: Long,
    val kind: ActionKind,
    val taskId: String,
    val at: Long,
    val tapDay: String,
    val from: ActionSource,
)
