package app.dailybacklog.nativekit.alarms

import android.util.Log
import java.util.concurrent.Executors

private const val TAG = "BacklogNative"
private val worker = Executors.newSingleThreadExecutor()

/**
 * Runs [work] off the main thread, one piece at a time. A failure is logged by its type only
 * (its message could quote a title) and never crashes the app. [done] always runs.
 */
internal fun inBackground(
    what: String,
    done: () -> Unit = {},
    work: () -> Unit,
) {
    worker.execute {
        try {
            work()
        } catch (error: RuntimeException) {
            Log.e(TAG, "$what failed: ${error.javaClass.simpleName}")
        } finally {
            done()
        }
    }
}
