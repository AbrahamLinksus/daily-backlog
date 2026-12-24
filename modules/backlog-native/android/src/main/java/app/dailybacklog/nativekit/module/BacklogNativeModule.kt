package app.dailybacklog.nativekit.module

import app.dailybacklog.nativekit.alarms.AlarmScheduler
import app.dailybacklog.nativekit.alarms.inBackground
import app.dailybacklog.nativekit.logic.ArmSteps
import app.dailybacklog.nativekit.logic.BridgeJson
import app.dailybacklog.nativekit.logic.SettingsPage
import app.dailybacklog.nativekit.logic.byWire
import app.dailybacklog.nativekit.widget.WidgetRedraw
import com.facebook.react.bridge.ReactContext
import com.facebook.react.common.LifecycleState
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

private const val ACTIONS_RECORDED = "actionsRecorded"

class BacklogNativeModule : Module() {
    private val reminders: ReminderCommands
        get() {
            val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
            return ReminderCommands.of(context)
        }

    private val settings: ReminderSettings
        get() {
            val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
            return ReminderSettings.of(context)
        }

    /** True if the app is in front and was told; otherwise the drain service has to run. */
    private fun tellAppInFront(): Boolean {
        val react = appContext.reactContext as? ReactContext
        if (react?.lifecycleState != LifecycleState.RESUMED) return false
        sendEvent(ACTIONS_RECORDED, emptyMap<String, Any>())
        return true
    }

    override fun definition() =
        ModuleDefinition {
            Name("BacklogNative")

            Events(ACTIONS_RECORDED)

            // A force stop drops every alarm, so opening the app arms them again and redraws.
            OnCreate {
                DrainSignal.listen(::tellAppInFront)
                appContext.reactContext?.let { context ->
                    inBackground("start") {
                        ArmSteps.run(
                            arm = { AlarmScheduler.of(context).reschedule() },
                            draw = { WidgetRedraw.of(context).redraw() },
                        )
                    }
                }
            }

            OnDestroy { DrainSignal.forget() }

            AsyncFunction("readActions") { -> reminders.readActions() }

            AsyncFunction("publish") { json: String -> reminders.publish(json) }

            AsyncFunction("scheduleTest") { json: String -> reminders.scheduleTest(json) }

            AsyncFunction("status") { -> BridgeJson.writeStatus(settings.status()) }

            AsyncFunction("openSettings") { page: String ->
                settings.open(accepted { byWire<SettingsPage>(page) })
            }
        }
}
