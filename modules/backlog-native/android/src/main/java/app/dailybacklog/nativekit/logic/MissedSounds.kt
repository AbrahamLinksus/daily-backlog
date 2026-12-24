package app.dailybacklog.nativekit.logic

/**
 * Missed reminders are shown together, and only the first of them makes a sound (docs/LLD.md
 * section 13.6). One is missed when it rings over a minute after its time.
 */
class MissedSounds {
    private var lastAtMs: Long? = null

    /**
     * The same for [plan] rung at [time]. It only decides about a sound, so if it cannot be worked
     * out the notification sounds: nothing here may stop it from being posted.
     */
    fun quiet(
        plan: AlarmPlan,
        time: PhoneTime,
    ): Boolean =
        try {
            quiet(time.nowMs - plan.due.triggerAt(time.zone), time.nowMs)
        } catch (_: RuntimeException) {
            false
        }

    /** True if this notification, [lateMs] after its time, must be silent. */
    @Synchronized
    fun quiet(
        lateMs: Long,
        nowMs: Long,
    ): Boolean {
        if (lateMs < MISSED_AFTER_MS) return false
        val together = lastAtMs?.let { nowMs - it in 0..TOGETHER_MS } == true
        lastAtMs = nowMs
        return together
    }

    private companion object {
        const val MISSED_AFTER_MS = 60_000L
        const val TOGETHER_MS = 10_000L
    }
}
