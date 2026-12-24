package app.dailybacklog.nativekit.module

import android.content.Context
import android.content.Intent
import android.util.Log
import com.facebook.react.HeadlessJsTaskService

private const val TAG = "BacklogNative"

/**
 * Tells JavaScript that an action was saved (docs/LLD.md section 13.5): the app in front gets an
 * event, otherwise [DrainService] starts. The action is already saved, so a failure only delays
 * it until the app next runs.
 */
internal object DrainSignal {
    @Volatile
    private var tellApp: (() -> Boolean)? = null

    /** [tell] returns false if the app is not in front. */
    fun listen(tell: () -> Boolean) {
        tellApp = tell
    }

    fun forget() {
        tellApp = null
    }

    fun actionsRecorded(context: Context) {
        if (!toldApp()) start(context)
    }

    /** A listener that fails, as React may while it shuts down, has not told the app. */
    private fun toldApp(): Boolean =
        try {
            tellApp?.invoke() == true
        } catch (error: RuntimeException) {
            Log.w(TAG, "app not told: ${error.javaClass.simpleName}")
            false
        }

    private fun start(context: Context) {
        try {
            context.startService(Intent(context, DrainService::class.java))
            HeadlessJsTaskService.acquireWakeLockNow(context)
        } catch (error: IllegalStateException) {
            // Android does not allow a start from the background at this moment.
            Log.w(TAG, "drain not started: ${error.javaClass.simpleName}")
        } catch (error: SecurityException) {
            Log.w(TAG, "drain not started: ${error.javaClass.simpleName}")
        }
    }
}
