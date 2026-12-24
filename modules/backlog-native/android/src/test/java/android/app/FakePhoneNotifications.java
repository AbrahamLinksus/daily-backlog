package android.app;

import android.service.notification.StatusBarNotification;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * A test stand-in that keeps channels and posted notifications, as Android does: making a channel
 * that exists changes nothing, and deleting one removes its notifications.
 */
public class FakePhoneNotifications extends NotificationManager {
    public final Map<String, NotificationChannel> channels = new LinkedHashMap<>();
    public final Map<String, Notification> shown = new LinkedHashMap<>();
    /** Channels on which posting fails, as for a sound Android may not read. */
    public final List<String> refused = new ArrayList<>();
    public boolean channelCreationFails;

    @Override
    public void createNotificationChannelGroup(NotificationChannelGroup group) {
    }

    @Override
    public void createNotificationChannel(NotificationChannel channel) {
        if (channelCreationFails && channel.getId().startsWith("snd_")) {
            throw new IllegalArgumentException("refused");
        }
        channels.putIfAbsent(channel.getId(), channel);
    }

    @Override
    public void createNotificationChannels(List<NotificationChannel> list) {
        list.forEach(this::createNotificationChannel);
    }

    @Override
    public NotificationChannel getNotificationChannel(String id) {
        return channels.get(id);
    }

    @Override
    public List<NotificationChannel> getNotificationChannels() {
        return new ArrayList<>(channels.values());
    }

    @Override
    public void deleteNotificationChannel(String id) {
        channels.remove(id);
        shown.values().removeIf(it -> id.equals(it.getChannelId()));
    }

    @Override
    public void notify(String tag, int id, Notification notification) {
        if (refused.contains(notification.getChannelId())) {
            throw new SecurityException("sound not readable");
        }
        shown.put(tag, notification);
    }

    @Override
    public void cancel(String tag, int id) {
        shown.remove(tag);
    }

    @Override
    public StatusBarNotification[] getActiveNotifications() {
        return shown.values().stream().map(Posted::new).toArray(StatusBarNotification[]::new);
    }

    private static final class Posted extends StatusBarNotification {
        private final Notification notice;

        Posted(Notification notice) {
            super("p", "p", 0, "t", 0, 0, 0, notice, null, 0L);
            this.notice = notice;
        }

        @Override
        public Notification getNotification() {
            return notice;
        }
    }
}
