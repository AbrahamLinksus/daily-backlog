package android.content;

import android.net.Uri;

/** A test stand-in for the Android class, which only throws on a PC. */
public class Intent {
    public static final String ACTION_VIEW = "android.intent.action.VIEW";
    public static final String ACTION_BOOT_COMPLETED = "android.intent.action.BOOT_COMPLETED";
    public static final String ACTION_MY_PACKAGE_REPLACED =
            "android.intent.action.MY_PACKAGE_REPLACED";
    public static final String ACTION_TIME_CHANGED = "android.intent.action.TIME_SET";
    public static final String ACTION_TIMEZONE_CHANGED = "android.intent.action.TIMEZONE_CHANGED";

    public Intent() {
    }

    /** Does nothing, as the constructor in the test jar does. */
    public Intent(Context context, Class<?> type) {
    }

    public Intent(String action, Uri data) {
    }

    public Intent setData(Uri data) {
        return this;
    }

    public Intent putExtra(String name, String value) {
        return this;
    }

    /** Fails as in the test jar: the widget tests rely on an alarm that cannot be armed. */
    public Intent setAction(String action) {
        throw new RuntimeException("Intent is not mocked");
    }

    public Intent setPackage(String name) {
        return this;
    }
}
