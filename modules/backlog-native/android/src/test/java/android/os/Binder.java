package android.os;

/** A test stand-in for the Android class, which only throws on a PC. */
public class Binder {
    /** Not Android's: who the test says is calling. */
    public static int callingUid;

    public static int getCallingUid() {
        return callingUid;
    }
}
