package app.dailybacklog.nativekit.logic

import java.io.IOException
import java.io.InputStream
import java.util.concurrent.Callable
import java.util.concurrent.Future
import java.util.concurrent.FutureTask
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.Semaphore
import java.util.concurrent.ThreadFactory
import java.util.concurrent.ThreadPoolExecutor
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean

private const val THREADS = 3
private const val IDLE_S = 10L

private val daemons = ThreadFactory { Thread(it, "sound-file").apply { isDaemon = true } }

/**
 * A few threads for work that may never return, such as reading another app's file. A stuck one
 * stays taken; nothing waits for a taken one, so there are never more than [threads].
 */
open class SoundWorkers(
    threads: Int = THREADS,
) {
    /** One for each thread without work. The pool's own idea of that lags behind a finished job. */
    private val free = Semaphore(threads)
    private val pool =
        ThreadPoolExecutor(
            threads,
            threads,
            IDLE_S,
            TimeUnit.SECONDS,
            LinkedBlockingQueue(),
            daemons,
        ).apply { allowCoreThreadTimeOut(true) }

    /** Null when every thread is taken. */
    open fun <T> start(work: () -> T): Future<T>? {
        if (!free.tryAcquire()) return null
        val begun = AtomicBoolean()
        // Freed before the result is handed over, so the next call finds the thread free.
        val job =
            FutureTask(
                Callable {
                    begun.set(true)
                    try {
                        work()
                    } finally {
                        free.release()
                    }
                },
            )
        var queued = false
        try {
            pool.execute {
                job.run()
                // Cancelled before it began, so the work never gave the thread back.
                if (!begun.get()) free.release()
            }
            queued = true
        } finally {
            if (!queued) free.release()
        }
        return job
    }

    companion object {
        /** One for the process: a new one for each call would not bound anything. */
        val shared = SoundWorkers()
    }
}

/** The stream of the chosen file, which whoever stops waiting closes to end a stuck read. */
internal class ChosenFile(
    private val source: () -> InputStream,
) {
    private var stream: InputStream? = null
    private var givenUp = false

    /** A stream that arrives after [giveUp] is closed here and not read. */
    fun open(): InputStream {
        val opened = source()
        val wanted =
            synchronized(this) {
                stream = opened
                !givenUp
            }
        if (wanted) return opened
        opened.close()
        throw IOException("given up")
    }

    /** Closes on a thread of its own: the close is another app's code too. */
    fun giveUp() {
        val opened =
            synchronized(this) {
                givenUp = true
                stream
            } ?: return
        daemons.newThread { closeQuietly(opened) }.start()
    }

    private fun closeQuietly(opened: InputStream) {
        try {
            opened.close()
        } catch (_: Throwable) {
            // Another app's code, on a thread of its own: anything left uncaught would end our
            // app, and nothing is left to do with a file that was given up.
        }
    }
}
