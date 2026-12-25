package app.dailybacklog.nativekit.module

import android.app.Activity
import android.util.Log
import app.dailybacklog.nativekit.dialogs.PickerDialogs
import app.dailybacklog.nativekit.logic.DialogSlot
import app.dailybacklog.nativekit.logic.DialogTurn
import app.dailybacklog.nativekit.logic.PickerJson
import expo.modules.kotlin.exception.CodedException

private const val TAG = "BacklogNative"

/**
 * `SystemDialogs` (docs/LLD.md section 13.1): each call takes and answers JSON text, when the
 * dialog closes. Call on the main thread. Without an activity, or while a dialog is already
 * open, the answer is at once that nothing was chosen.
 */
internal class DialogCommands(
    private val activity: () -> Activity?,
    private val slot: DialogSlot = DialogSlot(),
) {
    fun pickDate(
        json: String,
        done: (String) -> Unit,
        failed: (CodedException) -> Unit,
    ) {
        val request = accepted { PickerJson.readDate(json) }
        open(done, failed) { dialogs, turn -> dialogs.date(request, turn) }
    }

    fun pickTime(
        json: String,
        done: (String) -> Unit,
        failed: (CodedException) -> Unit,
    ) {
        val start = accepted { PickerJson.readTime(json) }
        open(done, failed) { dialogs, turn -> dialogs.time(start, turn) }
    }

    /** When the module goes. */
    fun cancel() = slot.cancel()

    private fun open(
        done: (String) -> Unit,
        failed: (CodedException) -> Unit,
        show: (PickerDialogs, DialogTurn) -> Unit,
    ) {
        try {
            slot.open({ done(PickerJson.writeChoice(it)) }) { turn ->
                val front = activity()?.takeUnless { it.isFinishing || it.isDestroyed }
                if (front == null) turn.answer(null) else show(PickerDialogs(front), turn)
            }
        } catch (error: RuntimeException) {
            Log.w(TAG, "dialog not shown: ${error.javaClass.simpleName}")
            failed(CodedException("ERR_DIALOG", "the dialog cannot be shown", null))
        }
    }
}
