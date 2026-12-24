package app.dailybacklog.nativekit.logic

/** What Android allows the reminders to do (docs/LLD.md section 6.1). */
data class ReminderStatus(
    val notifications: Boolean,
    val channelOn: Boolean,
    val exactAlarms: Boolean,
    val batteryUnrestricted: Boolean,
)

/** The Android settings page behind one line of the setup checklist. */
enum class SettingsPage(
    override val wire: String,
) : Wired {
    NOTIFICATIONS("notifications"),
    CHANNEL("channel"),
    EXACT_ALARMS("exactAlarms"),
    BATTERY("battery"),
}
