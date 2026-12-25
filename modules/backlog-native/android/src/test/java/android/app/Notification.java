package android.app;

import android.content.Context;

/** A test stand-in for the Android class, which only throws on a PC. */
public class Notification {
    public static final String CATEGORY_REMINDER = "reminder";
    public static final int GROUP_ALERT_SUMMARY = 1;
    public static final int GROUP_ALERT_CHILDREN = 2;

    public Action[] actions;
    private String channelId;
    private String group;
    private boolean summary;
    private int alertBehaviour;
    private PendingIntent deleteIntent;

    public boolean isGroupSummary() {
        return summary;
    }

    public int getGroupAlertBehavior() {
        return alertBehaviour;
    }

    public boolean hasDeleteIntent() {
        return deleteIntent != null;
    }

    public String getChannelId() {
        return channelId;
    }

    public String getGroup() {
        return group;
    }

    public static class Action {
    }

    public static class Builder {
        private String channelId;
        private String group;
        private boolean summary;
        private int alertBehaviour;
        private PendingIntent deleteIntent;

        public Builder(Context context, String channelId) {
            this.channelId = channelId;
        }

        public Builder setChannelId(String value) { channelId = value; return this; }
        public Builder setSmallIcon(int icon) { return this; }
        public Builder setContentTitle(CharSequence title) { return this; }
        public Builder setContentText(CharSequence text) { return this; }
        public Builder setCategory(String category) { return this; }
        public Builder setContentIntent(PendingIntent intent) { return this; }
        public Builder setAutoCancel(boolean value) { return this; }
        public Builder setTimeoutAfter(long ms) { return this; }
        public Builder addAction(Action action) { return this; }
        public Builder setGroup(String value) { group = value; return this; }
        public Builder setGroupSummary(boolean value) { summary = value; return this; }
        public Builder setGroupAlertBehavior(int value) { alertBehaviour = value; return this; }
        public Builder setDeleteIntent(PendingIntent value) { deleteIntent = value; return this; }

        public Notification build() {
            Notification built = new Notification();
            built.channelId = channelId;
            built.group = group;
            built.summary = summary;
            built.alertBehaviour = alertBehaviour;
            built.deleteIntent = deleteIntent;
            return built;
        }
    }
}
