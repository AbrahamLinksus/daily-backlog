package android.app;

import android.media.AudioAttributes;
import android.net.Uri;

/** A test stand-in for the Android class, which only throws on a PC. */
public class NotificationChannel {
    private final String id;
    private final CharSequence name;
    private final int importance;
    private String group;
    private Uri sound;
    private AudioAttributes audio;
    private boolean vibrates;
    private long[] pattern;

    public NotificationChannel(String id, CharSequence name, int importance) {
        this.id = id;
        this.name = name;
        this.importance = importance;
    }

    public String getId() { return id; }
    public CharSequence getName() { return name; }
    public int getImportance() { return importance; }
    public String getGroup() { return group; }
    public void setGroup(String value) { group = value; }
    public Uri getSound() { return sound; }
    public AudioAttributes getAudioAttributes() { return audio; }
    public void setSound(Uri value, AudioAttributes attributes) { sound = value; audio = attributes; }
    public boolean shouldVibrate() { return vibrates; }
    public void enableVibration(boolean value) { vibrates = value; }
    public long[] getVibrationPattern() { return pattern; }
    /** As on a phone, where setting a pattern also turns vibration on, and an empty one off. */
    public void setVibrationPattern(long[] value) {
        pattern = value;
        vibrates = value != null && value.length > 0;
    }
}
