package android.app;

import android.service.notification.StatusBarNotification;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * A test stand-in that keeps channels and posted notifications, as Android does: making a channel
 * that exists changes nothing, deleting one removes its notifications, and cancelling a group's
 * summary cancels the group.
 */
public class FakePhoneNotifications extends NotificationManager {
    public final Map<String, NotificationChannel> channels = new LinkedHashMap<>();
    public final Map<String, Notification> shown = new LinkedHashMap<>();
    private final Map<String, Integer> ids = new LinkedHashMap<>();
    /** Channels on which posting fails, as for a sound Android may not read. */
    public final List<String> refused = new ArrayList<>();
    public boolean channelCreationFails;
    public boolean summaryFails;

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
        if (summaryFails && notification.isGroupSummary()) {
            throw new IllegalStateException("refused");
        }
        shown.put(tag, notification);
        ids.put(tag, id);
    }

    @Override
    public void cancel(String tag, int id) {
        if (!shown.containsKey(tag) || ids.get(tag) != id) {
            return;
        }
        Notification gone = shown.remove(tag);
        if (gone.isGroupSummary()) {
            shown.values().removeIf(it -> gone.getGroup().equals(it.getGroup()));
        }
    }

    @Override
    public StatusBarNotification[] getActiveNotifications() {
        return shown.entrySet().stream()
                .map(it -> new Posted(it.getKey(), ids.get(it.getKey()), it.getValue()))
                .toArray(StatusBarNotification[]::new);
    }

    private static final class Posted extends StatusBarNotification {
        private final String postedTag;
        private final int postedId;
        private final Notification notice;

        Posted(String tag, int id, Notification notice) {
            super("p", "p", 0, "t", 0, 0, 0, notice, null, 0L);
            this.postedTag = tag;
            this.postedId = id;
            this.notice = notice;
        }

        @Override
        public String getTag() {
            return postedTag;
        }

        @Override
        public int getId() {
            return postedId;
        }

        @Override
        public Notification getNotification() {
            return notice;
        }
    }
}
