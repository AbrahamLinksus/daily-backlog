package app.dailybacklog.nativekit.logic

/** The order of a widget tick (docs/LLD.md section 7.4): save, the picture, alarms, the drain. */
object TickSteps {
    /**
     * Only [save] holds [NoticeLock]: a tick changes no notification, and drawing may be slow.
     * [draw] also runs for a tap that saved nothing, since its picture was behind.
     */
    fun run(
        save: () -> ActionDecision?,
        draw: () -> Unit,
        arm: (ActionDecision) -> Unit,
        drain: () -> Unit,
    ) {
        var saved: ActionDecision? = null
        TapSteps.run(
            save = { save().also { saved = it } },
            show = {},
            drain = drain,
            arm = {
                try {
                    draw()
                } finally {
                    saved?.let(arm)
                }
            },
        )
        if (saved == null) draw()
    }
}
