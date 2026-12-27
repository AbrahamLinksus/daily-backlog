package app.dailybacklog.nativekit.logic

import java.io.IOException
import kotlin.concurrent.thread

/**
 * One call to a folder, which is told when its caller stops waiting. Android cannot end every
 * call, so a call also asks before each change whether it was given up.
 */
class FolderCall {
    private var givenUp = false
    private val stops = mutableListOf<() -> Unit>()

    /** Fails once the call is given up: from then on it must change nothing. */
    @Synchronized
    fun check() {
        if (givenUp) throw IOException("given up")
    }

    /** [stop] ends what may be hanging. It runs when the call is given up, or now if it was. */
    fun onGiveUp(stop: () -> Unit) {
        val late =
            synchronized(this) {
                if (!givenUp) stops += stop
                givenUp
            }
        if (late) run(listOf(stop))
    }

    fun giveUp() {
        val pending =
            synchronized(this) {
                givenUp = true
                stops.toList().also { stops.clear() }
            }
        if (pending.isNotEmpty()) run(pending)
    }

    /** On a thread of its own: a stop is another app's code too, and may hang or throw. */
    private fun run(pending: List<() -> Unit>) {
        thread(isDaemon = true, name = "folder-stop") {
            pending.forEach {
                try {
                    it()
                } catch (_: Throwable) {
                    // Anything left uncaught would end our app, and the call is given up anyway.
                }
            }
        }
    }
}
