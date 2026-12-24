package app.dailybacklog.nativekit.logic

/** The order of a button tap (docs/LLD.md section 13.4): save, then the screen, then the drain. */
object TapSteps {
    /**
     * [save] commits before anything else happens; if it fails, nothing else does. [show] changes
     * the notification, under the same [NoticeLock] as the save. [arm] then runs even if [show]
     * failed, and [drain] only when an action was saved; neither holds the lock.
     */
    fun run(
        save: () -> ActionDecision?,
        show: (ActionDecision?) -> Unit,
        drain: () -> Unit,
        arm: () -> Unit = {},
    ) {
        var saved: ActionDecision? = null
        try {
            NoticeLock.hold {
                saved = save()
                show(saved)
            }
        } finally {
            try {
                if (saved != null) arm()
            } finally {
                if (saved?.action != null) drain()
            }
        }
    }
}
