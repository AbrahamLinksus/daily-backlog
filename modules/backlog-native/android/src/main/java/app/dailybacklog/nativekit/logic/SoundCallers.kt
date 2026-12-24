package app.dailybacklog.nativekit.logic

/** Who may read a pack sound (docs/LLD.md section 13.6): this app, Android and System UI. */
object SoundCallers {
    /** Android's own user id, the same on every phone. */
    private const val ANDROID_UID = 1000
    private const val SYSTEM_UI = "com.android.systemui"

    /** [packages] are those of the calling user id. */
    fun allowed(
        uid: Int,
        ownUid: Int,
        packages: () -> List<String>,
    ): Boolean = uid == ownUid || uid == ANDROID_UID || SYSTEM_UI in packages()
}
