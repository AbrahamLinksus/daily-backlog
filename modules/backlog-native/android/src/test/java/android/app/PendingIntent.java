package android.app;

import android.content.Context;
import android.content.Intent;

/** A test stand-in for the Android class, which only throws on a PC. */
public class PendingIntent {
    public static final int FLAG_IMMUTABLE = 0x04000000;
    public static final int FLAG_UPDATE_CURRENT = 0x08000000;

    public static PendingIntent getActivity(Context context, int code, Intent intent, int flags) {
        return new PendingIntent();
    }

    public static PendingIntent getBroadcast(Context context, int code, Intent intent, int flags) {
        return new PendingIntent();
    }
}
