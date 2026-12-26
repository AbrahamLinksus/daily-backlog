package app.dailybacklog.nativekit.module

import android.content.Context
import android.os.Handler
import android.os.Looper
import app.dailybacklog.nativekit.alarms.AlarmScheduler
import app.dailybacklog.nativekit.alarms.ReminderNotices
import app.dailybacklog.nativekit.alarms.inBackground
import app.dailybacklog.nativekit.logic.ArmSteps
import app.dailybacklog.nativekit.logic.BridgeJson
import app.dailybacklog.nativekit.logic.NoticeLock
import app.dailybacklog.nativekit.logic.SettingsPage
import app.dailybacklog.nativekit.logic.byWire
import app.dailybacklog.nativekit.widget.WidgetPin
import app.dailybacklog.nativekit.widget.WidgetRedraw
import com.facebook.react.bridge.ReactContext
import com.facebook.react.common.LifecycleState
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.modules.ModuleDefinitionBuilder

private const val ACTIONS_RECORDED = "actionsRecorded"

/** Android may handle a tap on a notification only after the app has come to the front. */
private const val TIDY_AGAIN_MS = 2_000L

class BacklogNativeModule : Module() {
    private val main by lazy { Handler(Looper.getMainLooper()) }
    private var tidyAgain: Runnable? = null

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

    private val sounds: SoundCommands
        get() {
            val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
            return SoundCommands.of(context)
        }

    private val pictures: PictureCommands by lazy {
        PictureCommands.of(appContext.reactContext ?: throw Exceptions.ReactContextLost())
    }

    private val packs: PackCommands by lazy {
        PackCommands.of(appContext.reactContext ?: throw Exceptions.ReactContextLost())
    }

    private val folders: FolderCommands by lazy {
        FolderCommands.of(appContext.reactContext ?: throw Exceptions.ReactContextLost())
    }

    private val dialogs = DialogCommands({ appContext.currentActivity })

    /** True if the app is in front and was told; otherwise the drain service has to run. */
    private fun tellAppInFront(): Boolean {
        val react = appContext.reactContext as? ReactContext
        if (react?.lifecycleState != LifecycleState.RESUMED) return false
        sendEvent(ACTIONS_RECORDED, emptyMap<String, Any>())
        return true
    }

    /** A force stop drops every alarm, so opening the app arms them again and redraws. */
    private fun armAndRedraw(context: Context) {
        inBackground("start") {
            ArmSteps.run(
                arm = { AlarmScheduler.of(context).reschedule() },
                draw = { WidgetRedraw.of(context).redraw() },
            )
        }
    }

    /** A tap on a reminder opens the app, and may leave the reminders' summary alone. */
    private fun tidyReminders(context: Context) {
        tidyOnce(context)
        cancelTidyAgain()
        tidyAgain = Runnable { tidyOnce(context) }.also { main.postDelayed(it, TIDY_AGAIN_MS) }
    }

    private fun cancelTidyAgain() {
        tidyAgain?.let(main::removeCallbacks)
    }

    private fun tidyOnce(context: Context) {
        inBackground("tidy") {
            NoticeLock.hold { ReminderNotices.of(context).tidyOnOpen() }
        }
    }

    override fun definition() =
        ModuleDefinition {
            Name("BacklogNative")

            Events(ACTIONS_RECORDED)

            OnCreate {
                DrainSignal.listen(::tellAppInFront)
                appContext.reactContext?.let(::armAndRedraw)
                appContext.reactContext?.let(::tidyReminders)
            }

            OnActivityEntersForeground {
                appContext.reactContext?.let(::tidyReminders)
            }

            OnDestroy {
                cancelTidyAgain()
                DrainSignal.forget()
                SoundCommands.stopPreview()
                main.post(dialogs::cancel)
            }

            AsyncFunction("readActions") { -> reminders.readActions() }

            AsyncFunction("publish") { json: String -> reminders.publish(json) }

            AsyncFunction("scheduleTest") { json: String -> reminders.scheduleTest(json) }

            AsyncFunction("status") { -> BridgeJson.writeStatus(settings.status()) }

            AsyncFunction("openSettings") { page: String ->
                settings.open(accepted { byWire<SettingsPage>(page) })
            }

            AsyncFunction("saveSound") { uri: String, folder: String, promise: Promise ->
                sounds.save(uri, folder, promise::resolve, promise::reject)
            }

            AsyncFunction("playSound") { json: String, promise: Promise ->
                sounds.play(json, promise::resolve, promise::reject)
            }

            AsyncFunction("stopSound") { promise: Promise ->
                sounds.stop({ promise.resolve() }, promise::reject)
            }

            pictureFunctions()

            folderFunctions()

            dialogFunctions()

            widgetFunctions()
        }

    private fun ModuleDefinitionBuilder.folderFunctions() {
        AsyncFunction("checkFolder") { uri: String, promise: Promise ->
            folders.check(uri, promise::resolve, promise::reject)
        }

        AsyncFunction("listFolder") { uri: String, promise: Promise ->
            folders.list(uri, promise::resolve, promise::reject)
        }

        AsyncFunction("createFile") { uri: String, name: String, promise: Promise ->
            folders.create(uri, name, promise::resolve, promise::reject)
        }

        AsyncFunction("readFile") { uri: String, promise: Promise ->
            folders.read(uri, promise::resolve, promise::reject)
        }

        AsyncFunction("writeFile") { uri: String, text: String, promise: Promise ->
            folders.write(uri, text, { promise.resolve() }, promise::reject)
        }

        AsyncFunction("deleteFile") { folder: String, uri: String, name: String, promise: Promise ->
            folders.delete(folder, uri, name, { promise.resolve() }, promise::reject)
        }
    }

    private fun ModuleDefinitionBuilder.widgetFunctions() {
        AsyncFunction("canPinWidget") { ->
            val context = appContext.reactContext
            BridgeJson.writePinned(context != null && WidgetPin.of(context).supported())
        }

        AsyncFunction("requestPinWidget") { ->
            val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
            BridgeJson.writePinned(WidgetPin.of(context).request())
        }
    }

    private fun ModuleDefinitionBuilder.dialogFunctions() {
        AsyncFunction("pickDate") { json: String, promise: Promise ->
            dialogs.pickDate(json, promise::resolve, promise::reject)
        }.runOnQueue(Queues.MAIN)

        AsyncFunction("pickTime") { json: String, promise: Promise ->
            dialogs.pickTime(json, promise::resolve, promise::reject)
        }.runOnQueue(Queues.MAIN)
    }

    private fun ModuleDefinitionBuilder.pictureFunctions() {
        AsyncFunction("inspectPicture") { uri: String, promise: Promise ->
            pictures.inspect(uri, promise::resolve, promise::reject)
        }

        AsyncFunction("savePicture") { uri: String, folder: String, name: String, promise: Promise ->
            pictures.save(uri, folder, name, promise::resolve, promise::reject)
        }

        AsyncFunction("importPack") { uri: String, folder: String, promise: Promise ->
            pictures.importPack(uri, folder, promise::resolve, promise::reject)
        }

        AsyncFunction("exportPack") { json: String, folder: String, name: String, promise: Promise ->
            packs.export(json, folder, name, { promise.resolve() }, promise::reject)
        }

        AsyncFunction("includedPacks") { promise: Promise ->
            pictures.includedPacks(promise::resolve, promise::reject)
        }
    }
}
