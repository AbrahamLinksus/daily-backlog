package app.dailybacklog.nativekit.logic

enum class AlarmStyleChoice(
    override val wire: String,
) : Wired {
    ALARM_CLOCK("alarmClock"),
    WHILE_IDLE("whileIdle"),
}

/**
 * docs/LLD.md section 13.1. The snapshot and sounds are stored as the JSON text that arrived;
 * each is read where it is used.
 */
data class PublishPayload(
    val storeSeq: Long,
    val seenActionSeq: Long,
    val ackActionIds: List<String>,
    val alarms: List<AlarmPlan>,
    val quietPast: Boolean,
    val alarmStyle: AlarmStyleChoice,
    val snapshotJson: String,
    val soundsJson: String,
)
