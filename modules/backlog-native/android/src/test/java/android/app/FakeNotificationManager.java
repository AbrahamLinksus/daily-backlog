package android.app;

import android.service.notification.StatusBarNotification;
import java.util.ArrayList;
import java.util.List;

/**
 * A test stand-in for the phone's notifications: what is on screen, and what was taken off it.
 * It lives in this package because Android's constructor is package-private.
 */
public class FakeNotificationManager extends NotificationManager {
    public final List<String> cancelled = new ArrayList<>();
    private final List<StatusBarNotification> posted;

    public FakeNotificationManager(List<StatusBarNotification> posted) {
        this.posted = posted;
    }

    @Override
    public StatusBarNotification[] getActiveNotifications() {
        return posted.toArray(new StatusBarNotification[0]);
    }

    @Override
    public void cancel(String tag, int id) {
        cancelled.add(tag + ":" + id);
    }
}
