package app.dailybacklog.nativekit.logic

/** Reminders before the picture (docs/LLD.md sections 13.2 step 6, 13.4). */
object ArmSteps {
    /** [draw] runs even if [arm] failed. A tick is the exception: see [TickSteps]. */
    fun run(
        arm: () -> Unit,
        draw: () -> Unit,
    ) {
        try {
            arm()
        } finally {
            draw()
        }
    }
}
