package app.dailybacklog.nativekit.logic

/** What a reminder notification says. All words but [confirmation]'s `snoozed` are published. */
object NoticeRules {
    /** The buttons in the order shown; none for a summary. */
    fun buttons(plan: AlarmPlan): List<Pair<ActionKind, String>> =
        plan.buttons
            ?.let {
                listOf(
                    ActionKind.COMPLETE to it.done,
                    ActionKind.SNOOZE to it.snooze,
                    ActionKind.TOMORROW to it.tomorrow,
                )
            }.orEmpty()

    /**
     * The text that replaces a tapped notification, or null to close it. A move to a day the
     * snapshot does not reach has no line, so that one closes too.
     */
    fun confirmation(
        reply: Reply,
        snapshot: WidgetSnapshot?,
        snoozed: String,
    ): String? =
        when (reply) {
            is Reply.Moved -> snapshot?.movedLine(reply.day)
            Reply.Snoozed -> snoozed
            Reply.Close, Reply.Redraw -> null
        }
}
