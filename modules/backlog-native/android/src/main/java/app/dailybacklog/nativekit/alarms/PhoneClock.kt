package app.dailybacklog.nativekit.alarms

import app.dailybacklog.nativekit.logic.PhoneTime
import java.time.ZoneId

/** The phone's moment and zone, read each time: both can change under a running app. */
internal fun phoneTime(): PhoneTime = PhoneTime(System.currentTimeMillis(), ZoneId.systemDefault())
