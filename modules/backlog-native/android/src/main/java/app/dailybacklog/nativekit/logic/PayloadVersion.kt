package app.dailybacklog.nativekit.logic

/** Payloads cross the module boundary as JSON with a version (docs/LLD.md section 13.1). */
object PayloadVersion {
    const val CURRENT = 1

    fun isSupported(version: Int): Boolean = version == CURRENT
}
