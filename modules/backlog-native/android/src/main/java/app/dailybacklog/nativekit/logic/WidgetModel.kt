package app.dailybacklog.nativekit.logic

import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale

/** The phone's moment: milliseconds, 'YYYY-MM-DD' and 'HH:MM'. */
data class Now(
    val ms: Long,
    val day: String,
    val time: String,
) {
    companion object {
        private val CLOCK = DateTimeFormatter.ofPattern("HH:mm", Locale.ROOT)

        fun at(
            ms: Long,
            zone: ZoneId,
        ): Now {
            val local = Instant.ofEpochMilli(ms).atZone(zone)
            return Now(ms, local.toLocalDate().toString(), local.format(CLOCK))
        }
    }
}

enum class WidgetStatus {
    /** Not connected, no usable snapshot, or no entry for today. */
    SETUP,
    NOTHING_PLANNED,
    DAY,
}

/** The two drawings of the one widget (docs/LLD.md section 13.2, Widget drawing). */
enum class WidgetLayout {
    WALK,
    FULL_LIST,
}

/** [done] is true for a filled tick; [undoable] while a second tap still reverses it. */
data class ModelRow(
    val taskId: String,
    val title: String,
    val meta: String,
    val metaHot: Boolean,
    val done: Boolean,
    val undoable: Boolean,
)

/**
 * The finished widget (docs/LLD.md section 7.2). The fixed texts for [WidgetStatus.SETUP] and
 * [WidgetStatus.NOTHING_PLANNED] are Android strings, so the lines are empty there.
 */
data class WidgetModel(
    val status: WidgetStatus,
    val openUrl: String,
    val state: CharacterState = CharacterState.NOTHING_DONE,
    val line: String = "",
    val shortLine: String = "",
    val done: Int = 0,
    val total: Int = 0,
    val rows: List<ModelRow> = emptyList(),
    val walkOnly: Boolean = false,
    val art: WidgetArt? = null,
    /** 'HH:MM' of the next open row to become late, once that minute is over. */
    val lateAfter: String? = null,
    /** The first late task's line, null when none is late. It names no task if names are hidden. */
    val lateLine: String? = null,
) {
    val progress: Float get() = if (total == 0) 0f else done.toFloat() / total

    /** [heightDp] is the widget's height. Null, when Android gives none, is the default 4 × 2. */
    fun layout(heightDp: Int?): WidgetLayout =
        if (walkOnly || heightDp == null || heightDp < LIST_MIN_DP) {
            WidgetLayout.WALK
        } else {
            WidgetLayout.FULL_LIST
        }

    /** The rows the full list has room for, 5 at most; none on the walk. */
    fun listedRows(heightDp: Int?): List<ModelRow> {
        if (heightDp == null || layout(heightDp) == WidgetLayout.WALK) return emptyList()
        return rows.take(minOf(LIST_ROWS, (heightDp - LIST_CHROME_DP) / ROW_DP))
    }

    companion object {
        private const val SETUP_URL = "dailybacklog://setup"
        private const val BACKLOG_URL = "dailybacklog://backlog"
        private const val TODAY_URL = "dailybacklog://today"
        private const val DAY_LIMIT = 5

        private const val LIST_MIN_DP = 250
        private const val LIST_CHROME_DP = 128
        private const val ROW_DP = 44
        private const val LIST_ROWS = 5

        fun build(
            snapshot: WidgetSnapshot?,
            pendingActions: List<RecordedAction>,
            undo: Map<String, Long>,
            now: Now,
        ): WidgetModel {
            val day = snapshot?.days?.firstOrNull { it.day == now.day }
            if (snapshot == null || !snapshot.connected || day == null) {
                return WidgetModel(
                    WidgetStatus.SETUP,
                    SETUP_URL,
                    walkOnly = snapshot?.hideNames == true,
                    art = snapshot.artFor(),
                )
            }
            val rows = overlay(day.rows, pendingActions)
            val total = day.total - (day.rows.size - rows.size)
            if (total <= 0) {
                return WidgetModel(
                    WidgetStatus.NOTHING_PLANNED,
                    BACKLOG_URL,
                    walkOnly = snapshot.hideNames,
                    art = snapshot.artFor(),
                )
            }
            val undoing = undo.filterValues { it - now.ms in 1..ActionRules.UNDO_MS }.keys
            val model = faceOf(day, rows, total, snapshot.gaveUpOn == now.day, now)
            return model.copy(
                rows = sorted(rows, undoing),
                walkOnly = snapshot.hideNames,
                art = snapshot.artFor(model.state),
            )
        }

        private fun WidgetSnapshot?.artFor(
            state: CharacterState = CharacterState.NOTHING_DONE,
        ): WidgetArt? = this?.art?.get(state)

        /** Applying the same actions twice gives the same rows. */
        private fun overlay(
            rows: List<WidgetRow>,
            actions: List<RecordedAction>,
        ): List<WidgetRow> =
            actions.sortedBy { it.seq }.fold(rows) { current, action ->
                when (action.kind) {
                    ActionKind.COMPLETE -> current.setDone(action.taskId, true)
                    ActionKind.REOPEN -> current.setDone(action.taskId, false)
                    ActionKind.TOMORROW -> current.filter { it.taskId != action.taskId }
                    ActionKind.SNOOZE -> current
                }
            }

        private fun List<WidgetRow>.setDone(
            taskId: String,
            done: Boolean,
        ): List<WidgetRow> = map { if (it.taskId == taskId) it.copy(done = done) else it }

        private fun sorted(
            rows: List<WidgetRow>,
            undoing: Set<String>,
        ): List<ModelRow> =
            rows
                .sortedWith(
                    compareBy<WidgetRow> { it.done && it.taskId !in undoing }.thenBy { it.order },
                ).map {
                    val undoable = it.taskId in undoing
                    ModelRow(it.taskId, it.title, it.meta, it.metaHot, it.done, undoable)
                }

        private fun faceOf(
            day: WidgetDay,
            rows: List<WidgetRow>,
            total: Int,
            gaveUpToday: Boolean,
            now: Now,
        ): WidgetModel {
            val done = rows.count { it.done }
            val open = rows.filter { !it.done }.sortedBy { it.order }
            val base = WidgetModel(WidgetStatus.DAY, TODAY_URL, done = done, total = total)
            if (gaveUpToday && open.isNotEmpty()) {
                return base.copy(
                    state = CharacterState.GIVEN_UP,
                    line = day.givenUp.line,
                    shortLine = day.givenUp.shortLine,
                )
            }
            val allDone = total != day.total && done == total
            val face = if (allDone) day.faces.last() else day.faces[done.coerceIn(day.faces.indices)]
            val late = open.firstOrNull { it.time != null && it.time < now.time }
            val tooMany = day.tooMany?.takeIf { total > DAY_LIMIT && open.isNotEmpty() }
            val line = late?.lateLine ?: tooMany ?: face.line
            // The app's rule (isLate): late only once the task's own minute is over.
            val next = open.mapNotNull { it.time }.filter { it >= now.time }.minOrNull()
            return base.copy(
                state = face.state,
                line = line,
                shortLine = face.shortLine,
                lateAfter = next,
                lateLine = late?.lateLine,
            )
        }
    }
}
