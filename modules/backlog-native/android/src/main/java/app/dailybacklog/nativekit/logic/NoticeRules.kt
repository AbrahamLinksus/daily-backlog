package app.dailybacklog.nativekit.logic

/** The character on a notification (docs/LLD.md section 13.2). */
sealed interface NoticePicture {
    /** Whose Crew picture to show, also if a pack's file cannot be shown. */
    val state: CharacterState

    data class Crew(
        override val state: CharacterState,
    ) : NoticePicture

    data class Pack(
        val path: String,
        val mirror: Boolean,
        override val state: CharacterState,
    ) : NoticePicture
}

private const val PICTURE_SIDE = 256

/** Far above a saved still picture; anything bigger is not read, so a receiver stays quick. */
private const val PICTURE_SOURCE_SIDE = 4_096
private const val PICTURE_SOURCE_BYTES = 4L * 1024 * 1024

/** The exact form of a pack's still picture (section 7.1). Nothing else is turned into a file. */
private val PACK_PICTURE =
    Regex(
        "packs/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/" +
            "[A-Za-z0-9_-]{1,80}\\.webp",
    )

/** What a reminder notification says. All words but [confirmation]'s last two are published. */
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

    /** The picture for the state [model] is in when the notification fires. */
    fun picture(model: WidgetModel): NoticePicture {
        val file = model.art?.file?.takeIf(PACK_PICTURE::matches)
        return if (file == null) {
            NoticePicture.Crew(model.state)
        } else {
            NoticePicture.Pack(file, model.art.mirror, model.state)
        }
    }

    fun isReadable(bytes: Long): Boolean = bytes in 1..PICTURE_SOURCE_BYTES

    /**
     * The size to decode a picture at: at most 256 px on its longer side, and never enlarged.
     * Null for one too big to read.
     */
    fun pictureSize(
        width: Int,
        height: Int,
    ): PictureSize? {
        val longer = maxOf(width, height)
        if (minOf(width, height) < 1 || longer > PICTURE_SOURCE_SIDE) return null
        if (longer <= PICTURE_SIDE) return PictureSize(width, height)
        return PictureSize(
            (width * PICTURE_SIDE / longer).coerceAtLeast(1),
            (height * PICTURE_SIDE / longer).coerceAtLeast(1),
        )
    }

    /**
     * The pack's picture, else The Crew's for the same state, else none. Whatever goes wrong, the
     * notification is still posted: [failed] only hears of it.
     */
    fun <T : Any> pictureOrFallback(
        picture: NoticePicture,
        fromPack: (NoticePicture.Pack) -> T?,
        fromCrew: (CharacterState) -> T?,
        failed: (Throwable) -> Unit,
    ): T? =
        (picture as? NoticePicture.Pack)?.let { attempt(failed) { fromPack(it) } }
            ?: attempt(failed) { fromCrew(picture.state) }

    private fun <T> attempt(
        failed: (Throwable) -> Unit,
        work: () -> T?,
    ): T? =
        try {
            work()
        } catch (error: Exception) {
            failed(error)
            null
        } catch (error: OutOfMemoryError) {
            failed(error)
            null
        }

    /**
     * The text that replaces a tapped notification, or null to close it. A move to a day the
     * snapshot does not reach has no line, so that one closes too. [snoozed] and [alreadyDone]
     * are Kotlin's own words.
     */
    fun confirmation(
        reply: Reply,
        snapshot: WidgetSnapshot?,
        snoozed: String,
        alreadyDone: String,
    ): String? =
        when (reply) {
            is Reply.Moved -> snapshot?.movedLine(reply.day)
            Reply.Snoozed -> snoozed
            Reply.AlreadyDone -> alreadyDone
            Reply.Close, Reply.Redraw -> null
        }
}
