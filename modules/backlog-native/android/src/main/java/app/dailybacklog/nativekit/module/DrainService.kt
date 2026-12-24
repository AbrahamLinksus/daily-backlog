package app.dailybacklog.nativekit.module

import android.content.Intent
import com.facebook.react.HeadlessJsTaskService
import com.facebook.react.bridge.Arguments
import com.facebook.react.jstasks.HeadlessJsTaskConfig

private const val TASK = "BacklogDrain"
private const val TIMEOUT_MS = 30_000L

/** Runs the JavaScript task that reads the recorded actions; T-10 registers it. */
class DrainService : HeadlessJsTaskService() {
    override fun getTaskConfig(intent: Intent?): HeadlessJsTaskConfig =
        // Allowed in the foreground: the app may be opened while the task runs.
        HeadlessJsTaskConfig(TASK, Arguments.createMap(), TIMEOUT_MS, true)
}
