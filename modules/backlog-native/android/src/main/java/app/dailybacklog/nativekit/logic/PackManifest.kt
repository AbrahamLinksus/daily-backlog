package app.dailybacklog.nativekit.logic

/** A stored picture as it goes into a pack file; [file] is relative to the private folder. */
data class ManifestPicture(
    val file: String,
    val mirror: Boolean,
)

/** What goes into a pack file; [sounds] are the stored files. */
data class PackManifest(
    val name: String,
    val pictures: Map<CharacterState, ManifestPicture>,
    val sounds: Map<CharacterState, String>,
)
