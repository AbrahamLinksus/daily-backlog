package app.dailybacklog.nativekit.module

import android.app.Activity
import android.app.Application
import android.content.Context
import android.content.Intent
import android.os.Bundle
import com.facebook.react.ReactActivity
import expo.modules.core.interfaces.ApplicationLifecycleListener
import expo.modules.core.interfaces.Package
import expo.modules.core.interfaces.ReactActivityLifecycleListener
import java.lang.ref.WeakReference

/**
 * True for a start that hands over the link of an earlier one: the screen is rebuilt after
 * Android removed it, or the app is opened from the recent apps list.
 */
internal fun isOldStart(
    restored: Boolean,
    flags: Int,
): Boolean = restored || flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY != 0

/**
 * A link is used once (docs/LLD.md section 13.5). Expo finds this class by its name and imports.
 */
class OldLinkPackage : Package {
    override fun createApplicationLifecycleListeners(
        context: Context,
    ): List<ApplicationLifecycleListener> = listOf(OldLinkDropper())

    override fun createReactActivityLifecycleListeners(
        activityContext: Context,
    ): List<ReactActivityLifecycleListener> = listOf(NewLinkKeeper())
}

private class OldLinkDropper : ApplicationLifecycleListener {
    override fun onCreate(application: Application) {
        application.registerActivityLifecycleCallbacks(DropBeforeCreate())
    }
}

/**
 * Before the screen is made, so before JavaScript can read the link. Only here is the saved state
 * seen: MainActivity passes null on to React.
 */
private class DropBeforeCreate : Application.ActivityLifecycleCallbacks {
    override fun onActivityPreCreated(
        activity: Activity,
        savedInstanceState: Bundle?,
    ) {
        if (activity !is ReactActivity) return
        val intent = activity.intent ?: return
        if (isOldStart(savedInstanceState != null, intent.flags)) intent.data = null
    }

    override fun onActivityCreated(
        activity: Activity,
        savedInstanceState: Bundle?,
    ) = Unit

    override fun onActivityStarted(activity: Activity) = Unit

    override fun onActivityResumed(activity: Activity) = Unit

    override fun onActivityPaused(activity: Activity) = Unit

    override fun onActivityStopped(activity: Activity) = Unit

    override fun onActivitySaveInstanceState(
        activity: Activity,
        outState: Bundle,
    ) = Unit

    override fun onActivityDestroyed(activity: Activity) = Unit
}

/**
 * A tap that rebuilds the screen arrives just after it, when React may not be listening yet:
 * keeping it on the activity lets JavaScript read it as the link of this start.
 */
private class NewLinkKeeper : ReactActivityLifecycleListener {
    private var screen = WeakReference<Activity>(null)

    override fun onCreate(
        activity: Activity,
        savedInstanceState: Bundle?,
    ) {
        screen = WeakReference(activity)
    }

    override fun onNewIntent(intent: Intent?): Boolean {
        if (intent?.data != null) screen.get()?.intent = intent
        return false
    }
}
