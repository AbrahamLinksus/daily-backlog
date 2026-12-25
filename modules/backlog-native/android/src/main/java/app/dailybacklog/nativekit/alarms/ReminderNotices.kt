package app.dailybacklog.nativekit.alarms

import android.app.NotificationManager
import android.content.Context

private const val NANOS_PER_MS = 1_000_000L

/** Android lists a new notification a moment after it is posted. */
private const val UNLISTED_MS = 2_000L

/** The same when the app comes to the front: longer would outlast a tap on a new reminder. */
private const val UNLISTED_ON_OPEN_MS = 500L

/** The reminders posted this moment, which Android may not list yet. */
internal class PostedLately(
    private val now: () -> Long = { System.nanoTime() / NANOS_PER_MS },
) {
    private val postedAt = mutableMapOf<String, Long>()

    @Synchronized
    fun add(tag: String) {
        postedAt[tag] = now()
    }

    @Synchronized
    fun forget(tags: Set<String>) {
        postedAt.keys.removeAll(tags)
    }

    @Synchronized
    fun anyWithin(ms: Long): Boolean = postedAt.values.any { now() - it < ms }
}

/**
 * The reminder notifications on screen, told apart by tag (the task id, or the alarm id). All are
 * in one group under a summary of our own: Android bundles loose notifications and mutes them.
 * Cancelling the summary cancels the whole group, so it goes only when no reminder is left. Call
 * under the [app.dailybacklog.nativekit.logic.NoticeLock].
 */
internal class ReminderNotices(
    private val manager: NotificationManager,
    private val lately: PostedLately = PostedLately(),
) {
    fun posted(tag: String) = lately.add(tag)

    fun cancel(tags: Set<String>) {
        tags.forEach { manager.cancel(it, ID) }
        tidy(tags)
    }

    /** Removes a summary left alone. [gone] were just removed, though Android may still list them. */
    fun tidy(gone: Set<String> = emptySet()) = removeLoneSummary(gone, UNLISTED_MS)

    /**
     * For a swipe. Android removes the notification before it says so, so a [tag] still listed
     * has been posted again since: it and its summary stay.
     */
    fun dismissed(tag: String) {
        if (tag in listed()) return
        lately.forget(setOf(tag))
        tidy()
    }

    /** For a tap on a reminder, which closes it and tells nobody. */
    fun tidyOnOpen() = removeLoneSummary(emptySet(), UNLISTED_ON_OPEN_MS)

    private fun removeLoneSummary(
        gone: Set<String>,
        unlistedMs: Long,
    ) {
        val listed = listed()
        lately.forget(listed + gone)
        if ((listed - gone).isEmpty() && !lately.anyWithin(unlistedMs)) {
            manager.cancel(SUMMARY_TAG, SUMMARY_ID)
        }
    }

    private fun listed(): Set<String> =
        manager.activeNotifications
            .filter { it.id == ID && it.notification.group == GROUP }
            .mapNotNull { it.tag }
            .toSet()

    companion object {
        /** Every reminder is posted under this number. */
        const val ID = 1

        /** The group of every reminder, and where its summary is posted. */
        const val GROUP = "reminders"
        const val SUMMARY_TAG = "reminder_summary"
        const val SUMMARY_ID = 2

        private val processLately = PostedLately()

        fun of(context: Context): ReminderNotices =
            ReminderNotices(context.getSystemService(NotificationManager::class.java), processLately)
    }
}
