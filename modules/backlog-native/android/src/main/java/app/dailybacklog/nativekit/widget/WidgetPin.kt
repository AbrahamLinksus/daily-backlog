package app.dailybacklog.nativekit.widget

import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.util.Log

private const val TAG = "BacklogNative"

/** Asks the launcher to put the widget on the home screen (SPEC F-10). */
internal class WidgetPin(
    /** Null on a device without widgets. */
    private val manager: AppWidgetManager?,
    private val provider: ComponentName,
) {
    /** Whether the launcher can add a widget for an app. Never throws. */
    fun supported(): Boolean = orNo { manager?.isRequestPinAppWidgetSupported == true }

    /**
     * True if the launcher took the request: it then asks the owner itself, who may still say
     * no. False if it cannot add widgets for an app, or refuses. Never throws.
     */
    fun request(): Boolean =
        supported() && orNo { manager?.requestPinAppWidget(provider, null, null) == true }

    /** Android throws, for one, if the app has just left the front. */
    private fun orNo(ask: () -> Boolean): Boolean =
        try {
            ask()
        } catch (error: RuntimeException) {
            Log.w(TAG, "widget not offered: ${error.javaClass.simpleName}")
            false
        }

    companion object {
        fun of(context: Context): WidgetPin =
            WidgetPin(
                AppWidgetManager.getInstance(context),
                ComponentName(context, BacklogWidgetProvider::class.java),
            )
    }
}
