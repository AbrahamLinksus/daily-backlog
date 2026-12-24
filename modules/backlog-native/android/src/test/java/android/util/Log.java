package android.util;

import java.util.ArrayList;
import java.util.List;

/** A test stand-in for Android's log, which only throws on a PC. It keeps the warnings. */
public final class Log {
    public static final List<String> warnings = new ArrayList<>();

    public static final List<String> errors = new ArrayList<>();

    private Log() {}

    public static int w(String tag, String message) {
        warnings.add(message);
        return 0;
    }

    public static int e(String tag, String message) {
        errors.add(message);
        return 0;
    }
}
