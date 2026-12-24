package app.dailybacklog.nativekit.store

/** One [read] for every [next]. A row that reads as null does not end the loop. */
internal fun <T> readRows(
    next: () -> Boolean,
    read: () -> T,
): List<T> =
    buildList {
        while (next()) add(read())
    }
