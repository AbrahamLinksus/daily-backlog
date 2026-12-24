package app.dailybacklog.nativekit.logic

/** A sound of the chosen pack. A state without one plays the phone's default. */
sealed interface Sound {
    /** One of The Crew's tones, `crew_<name>` in `res/raw`. */
    data class Crew(
        val name: CharacterState,
    ) : Sound

    /** A pack's own file. [path] is `packs/<packId>/sounds/<hash>.<type>` in the private folder. */
    data class Stored(
        val packId: String,
        val hash: String,
        val path: String,
    ) : Sound
}

data class SoundSettings(
    val on: Boolean,
    val byState: Map<CharacterState, Sound>,
)

/** A state's sound and the Android channel that plays it. */
data class SoundChoice(
    val channelId: String,
    val state: CharacterState,
    val sound: Sound,
)

/** Which channel a notification belongs on (docs/LLD.md section 13.6). */
object SoundRules {
    /** Raised whenever The Crew's tones change, so that they get new channels. */
    const val CREW_SOUND_VERSION = 1
    private const val PREFIX = "snd_"
    private const val HASH_IN_ID = 16

    fun channelId(
        state: CharacterState,
        sound: Sound,
    ): String {
        val suffix =
            when (sound) {
                is Sound.Crew -> "crew$CREW_SOUND_VERSION"
                is Sound.Stored -> sound.hash.take(HASH_IN_ID)
            }
        return "${statePrefix(state)}$suffix"
    }

    /** The state now, with actions not yet applied; null without an entry for today. */
    fun stateOf(model: WidgetModel): CharacterState? =
        model.state.takeIf { model.status != WidgetStatus.SETUP }

    /** Null for the phone's default: switch off, no state, or no sound for the state. */
    fun pick(
        settings: SoundSettings?,
        state: CharacterState?,
    ): SoundChoice? {
        if (settings == null || !settings.on || state == null) return null
        return settings.byState[state]?.let { SoundChoice(channelId(state, it), state, it) }
    }

    /** A channel for each state that has a sound. None while off: the channels stay as they are. */
    fun wanted(settings: SoundSettings): List<SoundChoice> =
        if (!settings.on) {
            emptyList()
        } else {
            settings.byState.map { (state, sound) ->
                SoundChoice(channelId(state, sound), state, sound)
            }
        }

    /**
     * The channel whose importance and vibration a new channel of [state] copies, or null. One
     * that shows nothing is preferred: a channel kept only for its notification is older.
     */
    fun replaced(
        existing: List<String>,
        choice: SoundChoice,
        showing: Set<String>,
    ): String? =
        existing
            .filter { it.startsWith(statePrefix(choice.state)) && it != choice.channelId }
            .minByOrNull { if (it in showing) 1 else 0 }

    /**
     * The sound channels to delete after a publish. One with a notification showing waits, and so
     * does the old channel of a state whose new one could not be made. None while off.
     */
    fun unused(
        existing: List<String>,
        settings: SoundSettings,
        showing: Set<String>,
    ): List<String> {
        if (!settings.on) return emptyList()
        val wanted = wanted(settings)
        val ids = wanted.map { it.channelId }.toSet()
        val missing = wanted.filter { it.channelId !in existing }.map { statePrefix(it.state) }
        return existing.filter { id ->
            id.startsWith(PREFIX) &&
                id !in ids &&
                id !in showing &&
                missing.none(id::startsWith)
        }
    }

    /**
     * The channel to post on, or null for the phone's default. Whatever goes wrong with a sound,
     * the notification is still posted: [failed] only hears of it.
     */
    fun channelOrDefault(
        pick: () -> SoundChoice?,
        usable: (Sound) -> Boolean,
        ensure: (SoundChoice) -> Unit,
        failed: (Exception) -> Unit,
    ): String? =
        try {
            pick()?.takeIf { usable(it.sound) }?.also(ensure)?.channelId
        } catch (error: Exception) {
            failed(error)
            null
        }

    private fun statePrefix(state: CharacterState): String = "$PREFIX${state.wire}_"
}
