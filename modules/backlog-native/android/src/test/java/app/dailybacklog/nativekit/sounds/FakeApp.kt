package app.dailybacklog.nativekit.sounds

import android.content.Context
import android.content.ContextWrapper
import android.content.pm.PackageManager
import android.content.res.Resources
import java.io.File

internal const val APP = "app.dailybacklog"

/** The app's context: its folder, names, the tones in the build and the other apps' names. */
internal class FakeApp(
    private val folder: File,
    private val tonesInBuild: Boolean = true,
    private val packagesByUid: Map<Int, Array<String>> = emptyMap(),
) : ContextWrapper(null) {
    override fun getApplicationContext(): Context = this

    override fun getFilesDir(): File = folder

    override fun getPackageName(): String = APP

    // Final on a phone, open in the jar the tests run against.
    @Suppress("OVERRIDING_FINAL_MEMBER")
    override fun getString(id: Int): String = "name $id"


    override fun getPackageManager(): PackageManager =
        object : PackageManager() {
            override fun getPackagesForUid(uid: Int): Array<String>? = packagesByUid[uid]
        }

    override fun getResources(): Resources =
        object : Resources(null, null, null) {
            override fun getIdentifier(
                name: String?,
                defType: String?,
                defPackage: String?,
            ): Int = if (tonesInBuild) 1 else 0

            override fun getText(id: Int): CharSequence = "name $id"

            override fun getString(id: Int): String = "name $id"
        }
}
