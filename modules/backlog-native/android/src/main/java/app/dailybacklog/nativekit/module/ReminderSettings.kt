package app.dailybacklog.nativekit.module

import android.app.AlarmManager
import android.app.NotificationManager
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import app.dailybacklog.nativekit.logic.ReminderStatus
import app.dailybacklog.nativekit.logic.SettingsPage
import app.dailybacklog.nativekit.notify.ReminderChannels

/** Some phones lack a settings page, and some protect it: either way [fallback] opens instead. */
internal fun openOrElse(
    open: () -> Unit,
    fallback: () -> Unit,
) {
    try {
        open()
    } catch (_: ActivityNotFoundException) {
        fallback()
    } catch (_: SecurityException) {
        fallback()
    }
}

/** The permissions behind the reminders, and the Android page where each is turned on. */
internal class ReminderSettings(
    private val context: Context,
    private val notifications: NotificationManager,
    private val alarms: AlarmManager,
    private val power: PowerManager,
) {
    fun status(): ReminderStatus {
        ReminderChannels.ensure(context, notifications)
        return ReminderStatus(
            notifications = notifications.areNotificationsEnabled(),
            channelOn = ReminderChannels.allOn(notifications),
            exactAlarms =
                Build.VERSION.SDK_INT < Build.VERSION_CODES.S || alarms.canScheduleExactAlarms(),
            batteryUnrestricted = power.isIgnoringBatteryOptimizations(context.packageName),
        )
    }

    /** Falls back to the app's own page on a phone that lacks the exact one. */
    fun open(page: SettingsPage) {
        openOrElse({ start(intentFor(page)) }, { start(appDetails()) })
    }

    private fun start(intent: Intent) =
        context.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))

    private fun intentFor(page: SettingsPage): Intent =
        when (page) {
            SettingsPage.NOTIFICATIONS, SettingsPage.CHANNEL ->
                Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                    .putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
            SettingsPage.EXACT_ALARMS -> exactAlarms()
            // The list of all apps: asking directly would need a permission we do not have.
            SettingsPage.BATTERY -> Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)
        }

    private fun exactAlarms(): Intent =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, ownPackage())
        } else {
            appDetails()
        }

    private fun appDetails(): Intent =
        Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, ownPackage())

    private fun ownPackage(): Uri = Uri.fromParts("package", context.packageName, null)

    companion object {
        fun of(context: Context): ReminderSettings {
            val app = context.applicationContext
            return ReminderSettings(
                app,
                app.getSystemService(NotificationManager::class.java),
                app.getSystemService(AlarmManager::class.java),
                app.getSystemService(PowerManager::class.java),
            )
        }
    }
}
