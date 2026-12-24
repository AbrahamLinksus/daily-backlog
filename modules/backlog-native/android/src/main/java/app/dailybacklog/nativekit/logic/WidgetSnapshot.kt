package app.dailybacklog.nativekit.logic

enum class CharacterState(
    override val wire: String,
) : Wired {
    NOTHING_DONE("nothing_done"),
    STARTED("started"),
    OVER_HALFWAY("over_halfway"),
    NEARLY_THERE("nearly_there"),
    ALL_DONE("all_done"),
    GIVEN_UP("given_up"),
}

data class WidgetArt(
    val file: String?,
    val crew: String,
    val mirror: Boolean,
)

data class Face(
    val state: CharacterState,
    val line: String,
    val shortLine: String,
)

data class GivenUpLines(
    val line: String,
    val shortLine: String,
)

data class WidgetRow(
    val taskId: String,
    val order: Int,
    val title: String,
    val meta: String,
    val metaHot: Boolean,
    val done: Boolean,
    val time: String?,
    val lateLine: String,
)

data class WidgetDay(
    val day: String,
    val dayName: String,
    val total: Int,
    val rows: List<WidgetRow>,
    val faces: List<Face>,
    val givenUp: GivenUpLines,
    val tooMany: String?,
    val movedLine: String,
)

/** What TypeScript prepares for the widget (docs/LLD.md section 7.1). */
data class WidgetSnapshot(
    val connected: Boolean,
    val hideNames: Boolean,
    val gaveUpOn: String?,
    val art: Map<CharacterState, WidgetArt>,
    val days: List<WidgetDay>,
) {
    /** The line for a move to [day], from that day's entry. Null outside the snapshot's days. */
    fun movedLine(day: String): String? = days.firstOrNull { it.day == day }?.movedLine
}
