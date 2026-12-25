package app.dailybacklog.nativekit.logic

/**
 * Lets one dialog be open at a time, and answers every request exactly once. Not thread safe:
 * all calls are made on the main thread.
 */
class DialogSlot {
    private var current: DialogTurn? = null

    /**
     * Runs [show] with the turn of this request. While another dialog is open, [reply] gets null
     * at once and nothing is shown. If [show] fails, the slot is free again, [reply] is not
     * called and the failure is passed on.
     */
    fun open(
        reply: (String?) -> Unit,
        show: (DialogTurn) -> Unit,
    ) {
        if (current != null) return reply(null)
        val turn = DialogTurn(reply) { current = null }
        current = turn
        var shown = false
        try {
            show(turn)
            shown = true
        } finally {
            if (!shown) turn.drop()
        }
    }

    /** The open dialog, if any, is closed and answered with null. */
    fun cancel() {
        current?.answer(null)
    }
}

/** One request for a dialog. The first answer counts; later ones do nothing. */
class DialogTurn internal constructor(
    private var reply: ((String?) -> Unit)?,
    private val free: () -> Unit,
) {
    private var close: () -> Unit = {}

    /** [action] takes the dialog off the screen. It runs once, when the turn ends. */
    fun onClose(action: () -> Unit) {
        close = action
    }

    fun answer(value: String?) {
        val waiting = reply ?: return
        try {
            drop()
        } finally {
            // Even if taking the dialog off the screen fails.
            waiting(value)
        }
    }

    /** Ends the turn without an answer. */
    internal fun drop() {
        if (reply == null) return
        reply = null
        free()
        close()
    }
}
