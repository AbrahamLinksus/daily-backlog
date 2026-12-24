package app.dailybacklog.nativekit.alarms

import android.app.AlarmManager
import android.app.PendingIntent

/** One way of asking Android for an alarm (docs/LLD.md section 13.2, "Alarm calls"). */
internal interface AlarmStyle {
    fun arm(
        manager: AlarmManager,
        atMs: Long,
        fire: PendingIntent,
    )
}

/** Never delayed by Doze; Android shows its alarm icon. [open] is what a tap on that opens. */
internal class AlarmClockStyle(
    private val open: PendingIntent?,
) : AlarmStyle {
    override fun arm(
        manager: AlarmManager,
        atMs: Long,
        fire: PendingIntent,
    ) = manager.setAlarmClock(AlarmManager.AlarmClockInfo(atMs, open), fire)
}

/** No alarm icon; at most one per nine minutes while the phone is idle. */
internal class WhileIdleStyle : AlarmStyle {
    override fun arm(
        manager: AlarmManager,
        atMs: Long,
        fire: PendingIntent,
    ) = manager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, atMs, fire)
}

/** For a phone that does not allow exact alarms: it may ring late, but it rings. */
internal class InexactStyle : AlarmStyle {
    override fun arm(
        manager: AlarmManager,
        atMs: Long,
        fire: PendingIntent,
    ) = manager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, atMs, fire)
}
