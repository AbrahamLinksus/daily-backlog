package app.dailybacklog.nativekit.logic

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** The channel a notification goes on (docs/LLD.md section 13.6). */
class SoundRulesTest {
    private val hash = "0123456789abcdef".repeat(4)
    private val stored = Sound.Stored(id(1), hash, "packs/${id(1)}/sounds/$hash.wav")
    private val crew =
        SoundSettings(true, CharacterState.entries.associateWith { Sound.Crew(it) })

    @Test
    fun everyStateWithACrewToneHasItsOwnChannel() {
        CharacterState.entries.forEach {
            assertEquals("snd_${it.wire}_crew1", SoundRules.pick(crew, it)?.channelId)
        }
    }

    @Test
    fun everyStateWithAFileIsNamedAfterItsHash() {
        CharacterState.entries.forEach {
            val settings = SoundSettings(true, mapOf(it to stored))

            val choice = SoundRules.pick(settings, it)

            assertEquals("snd_${it.wire}_0123456789abcdef", choice?.channelId)
        }
    }

    @Test
    fun aMissingSoundSwitchOffNoStateOrNoSettingsGiveTheDefault() {
        CharacterState.entries.forEach {
            assertNull(SoundRules.pick(SoundSettings(true, crew.byState - it), it))
            assertNull(SoundRules.pick(crew.copy(on = false), it))
        }
        assertNull(SoundRules.pick(crew, null))
        assertNull(SoundRules.pick(null, CharacterState.STARTED))
    }

    @Test
    fun theStateIsTheWidgetsAndNoneWithoutAnEntryForToday() {
        val model = WidgetModel(WidgetStatus.DAY, "", state = CharacterState.NEARLY_THERE)

        assertEquals(CharacterState.NEARLY_THERE, SoundRules.stateOf(model))
        assertNull(SoundRules.stateOf(model.copy(status = WidgetStatus.SETUP)))
        val empty = WidgetModel(WidgetStatus.NOTHING_PLANNED, "")
        assertEquals(CharacterState.NOTHING_DONE, SoundRules.stateOf(empty))
    }

    @Test
    fun aSoundThatFailsAtAnyStepGivesTheDefault() {
        val choice = SoundRules.pick(crew, CharacterState.STARTED)
        val failures = mutableListOf<Exception>()

        fun channel(
            pick: () -> SoundChoice? = { choice },
            usable: (Sound) -> Boolean = { true },
            ensure: (SoundChoice) -> Unit = {},
        ) = SoundRules.channelOrDefault(pick, usable, ensure, failures::add)

        assertEquals("snd_started_crew1", channel())
        assertNull(channel(pick = { null }))
        assertNull(channel(pick = { error("state") }))
        assertNull(channel(usable = { false }))
        assertNull(channel(usable = { throw SecurityException() }))
        assertNull(channel(ensure = { error("channel") }))
        assertEquals(3, failures.size)
    }

    @Test
    fun aNewChannelCopiesTheStatesOldOneAndPrefersTheOneShowingNothing() {
        val choice = SoundChoice("snd_started_new", CharacterState.STARTED, stored)
        val existing = listOf("reminders", "snd_all_done_x", "snd_started_a", "snd_started_b")

        assertEquals("snd_started_b", SoundRules.replaced(existing, choice, setOf("snd_started_a")))
        assertEquals("snd_started_a", SoundRules.replaced(existing, choice, emptySet()))
        assertNull(SoundRules.replaced(listOf("reminders"), choice, emptySet()))
    }

    @Test
    fun unusedChannelsGoButNotOneShowingOrOneWhoseSuccessorIsMissing() {
        val settings = SoundSettings(true, mapOf(CharacterState.STARTED to stored))
        val new = "snd_started_0123456789abcdef"
        val existing =
            listOf("reminders", "confirmations", "snd_started_old", "snd_all_done_crew1")

        assertEquals(
            listOf("snd_started_old", "snd_all_done_crew1"),
            SoundRules.unused(existing + new, settings, emptySet()),
        )
        assertEquals(
            listOf("snd_started_old"),
            SoundRules.unused(existing + new, settings, setOf("snd_all_done_crew1")),
        )
        assertEquals(
            listOf("snd_all_done_crew1"),
            SoundRules.unused(existing, settings, emptySet()),
        )
    }

    @Test
    fun withTheSwitchOffChannelsAreNeitherMadeNorRemoved() {
        val off = crew.copy(on = false)

        assertEquals(emptyList<SoundChoice>(), SoundRules.wanted(off))
        assertEquals(emptyList<String>(), SoundRules.unused(listOf("snd_started_a"), off, emptySet()))
    }

    @Test
    fun publishedSoundsAreReadAndABadEntryOnlyLosesItsOwnState() {
        val json =
            """{"on":true,"packId":"crew","byState":{
            "started":{"kind":"crew","name":"started"},
            "all_done":{"kind":"file","path":"../x.wav","hash":"$hash"},
            "given_up":{"kind":"file","path":"${stored.path}","hash":"$hash"},
            "nearly_there":7}}"""

        val settings = SoundJson.readSettings(json)

        val expected =
            mapOf(
                CharacterState.STARTED to Sound.Crew(CharacterState.STARTED),
                CharacterState.GIVEN_UP to stored,
            )
        assertEquals(SoundSettings(true, expected), settings)
        listOf(null, "{}", "not json").forEach { assertNull(SoundJson.readSettings(it)) }
    }

    @Test
    fun onlyTheFirstOfSeveralMissedRemindersMakesASound() {
        val missed = MissedSounds()

        assertEquals(false, missed.quiet(5_000, 0))
        assertEquals(false, missed.quiet(600_000, 100))
        assertEquals(true, missed.quiet(600_000, 200))
        assertEquals(false, missed.quiet(0, 300))
        assertEquals(false, missed.quiet(600_000, 60_000))
    }

    private fun id(n: Int) = "00000000-0000-4000-8000-00000000000$n"
}
