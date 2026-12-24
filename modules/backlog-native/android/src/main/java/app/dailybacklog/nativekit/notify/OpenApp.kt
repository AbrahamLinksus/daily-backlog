package app.dailybacklog.nativekit.notify

import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri

/** Opens this app, and no other, at one of its `dailybacklog://` links. */
internal fun openAppIntent(
    context: Context,
    url: String,
): PendingIntent =
    PendingIntent.getActivity(
        context,
        0,
        Intent(Intent.ACTION_VIEW, Uri.parse(url)).setPackage(context.packageName),
        PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
    )
