package app.dailybacklog.nativekit.logic

/** The order of a publish (docs/LLD.md section 13.2): save, then what is on the phone. */
object PublishSteps {
    /**
     * [cancel] removes notifications under the same [NoticeLock] as the save. Once the publish is
     * saved, [after] runs even if [cancel] failed; it does not hold the lock. A refused publish
     * changes nothing.
     */
    fun run(
        save: () -> PublishDecision,
        cancel: (Set<String>) -> Unit,
        after: () -> Unit,
    ): PublishResult {
        var saved: PublishDecision? = null
        try {
            NoticeLock.hold {
                val decision = save()
                saved = decision
                if (decision.result == PublishResult.OK) cancel(decision.cancelTags)
            }
        } finally {
            if (saved?.result == PublishResult.OK) after()
        }
        return checkNotNull(saved).result
    }
}
