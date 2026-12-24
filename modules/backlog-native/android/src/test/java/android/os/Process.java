package android.os;

/** A test stand-in for the Android class, which only throws on a PC. */
public class Process {
    public static final int OWN_UID = 10123;

    public static int myUid() {
        return OWN_UID;
    }
}
