package android.app;

/** A test stand-in for the Android class, which only throws on a PC. */
public class NotificationChannelGroup {
    private final String id;

    public NotificationChannelGroup(String id, CharSequence name) {
        this.id = id;
    }

    public String getId() {
        return id;
    }

    public boolean isBlocked() {
        return false;
    }
}
