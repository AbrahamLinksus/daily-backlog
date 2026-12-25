package app.dailybacklog.nativekit.module

import android.util.Log
import expo.modules.kotlin.exception.CodedException
import java.util.concurrent.Executor

private const val TAG = "BacklogNative"

/**
 * Runs [work] on this queue and always answers, once, with its result or with [refusal]. An
 * uncaught throwable there, an Error too, would end the app and leave the caller waiting. A
 * [CodedException] thrown by [work] is passed on as it is.
 */
internal fun <T : Any> Executor.answer(
    refusal: CodedException,
    done: (T) -> Unit,
    failed: (CodedException) -> Unit,
    work: () -> T,
) = execute {
    var reason = refusal
    val result =
        try {
            work()
        } catch (error: CodedException) {
            reason = error
            null
        } catch (error: Throwable) {
            // By type only: the message could name the owner's file.
            Log.w(TAG, "${refusal.message}: ${error.javaClass.simpleName}")
            null
        }
    if (result == null) failed(reason) else done(result)
}
