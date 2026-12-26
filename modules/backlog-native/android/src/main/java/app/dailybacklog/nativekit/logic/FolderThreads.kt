package app.dailybacklog.nativekit.logic

import java.util.concurrent.Future
import java.util.concurrent.FutureTask

/**
 * Threads for folder calls, which may never return; a stuck one stays taken. One folder, and one
 * storage app, can take only some of them, so a hung one leaves room for the others.
 */
class FolderThreads(
    private val perFolder: Int = 2,
    private val perApp: Int = 4,
    private val total: Int = 8,
) {
    /** The folder of each running call. */
    private val running = mutableListOf<String>()

    /** [address] is the folder or a file in it. Null when no thread may be taken for it. */
    fun <T> start(
        address: String,
        work: () -> T,
    ): Future<T>? {
        val folder = address.substringBefore("/document/").trimEnd('/')
        synchronized(running) {
            if (full(folder)) return null
            running += folder
        }
        // The place is free before the result is handed over, so the next call finds it.
        val job =
            FutureTask {
                try {
                    work()
                } finally {
                    synchronized(running) { running.remove(folder) }
                }
            }
        Thread(job, "folder-call").apply { isDaemon = true }.start()
        return job
    }

    private fun full(folder: String): Boolean =
        running.size >= total ||
            running.count { it == folder } >= perFolder ||
            running.count { appOf(it) == appOf(folder) } >= perApp

    private fun appOf(folder: String): String = folder.substringAfter("://").substringBefore("/")
}
