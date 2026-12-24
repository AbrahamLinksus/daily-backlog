package app.dailybacklog.nativekit.logic

import org.junit.Assert.assertEquals
import org.junit.Test

/** What follows a publish (docs/LLD.md section 13.2). */
class PublishStepsTest {
    private val done = mutableListOf<String>()

    private fun run(
        result: PublishResult,
        cancel: (Set<String>) -> Unit = { done.add("cancel") },
    ) = PublishSteps.run({ PublishDecision(result) }, cancel) { done.add("after") }

    @Test
    fun aSavedPublishCancelsThenRunsTheRest() {
        assertEquals(PublishResult.OK, run(PublishResult.OK))
        assertEquals(listOf("cancel", "after"), done)
    }

    @Test
    fun aRefusedPublishChangesNothing() {
        assertEquals(PublishResult.OLDER_STORE, run(PublishResult.OLDER_STORE))
        assertEquals(emptyList<String>(), done)
    }

    @Test
    fun aFailedCancelStillRunsTheRest() {
        val failed = runCatching { run(PublishResult.OK) { error("cancel") } }

        assertEquals(true, failed.isFailure)
        assertEquals(listOf("after"), done)
    }
}
