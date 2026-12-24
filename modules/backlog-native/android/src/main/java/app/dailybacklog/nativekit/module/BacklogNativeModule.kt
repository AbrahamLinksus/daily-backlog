package app.dailybacklog.nativekit.module

import app.dailybacklog.nativekit.alarms.AlarmScheduler
import app.dailybacklog.nativekit.alarms.inBackground
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class BacklogNativeModule : Module() {
    private val reminders: ReminderCommands
        get() {
            val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
            return ReminderCommands.of(context)
        }

    override fun definition() =
        ModuleDefinition {
            Name("BacklogNative")

            // A force stop drops every alarm, so opening the app arms them again.
            OnCreate {
                appContext.reactContext?.let { context ->
                    inBackground("start") { AlarmScheduler.of(context).reschedule() }
                }
            }

            AsyncFunction("readActions") { -> reminders.readActions() }

            AsyncFunction("publish") { json: String -> reminders.publish(json) }

            AsyncFunction("scheduleTest") { json: String -> reminders.scheduleTest(json) }
        }
}
