package app.dailybacklog.nativekit.logic

/**
 * Held around "change the store, then change the notifications", so that a publish, an alarm and
 * a tap cannot undo each other's notification. Take it before any database transaction, never
 * inside one, and do not wait for anything while holding it.
 */
object NoticeLock {
    fun <T> hold(change: () -> T): T = synchronized(this) { change() }
}
