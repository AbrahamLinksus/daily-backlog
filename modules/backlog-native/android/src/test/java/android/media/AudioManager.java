package android.media;

/** A test stand-in for the Android class, which only throws on a PC. */
public class AudioManager {
    public static final int STREAM_NOTIFICATION = 5;
    public static final int RINGER_MODE_SILENT = 0;
    public static final int RINGER_MODE_VIBRATE = 1;
    public static final int RINGER_MODE_NORMAL = 2;

    public int ringerMode = RINGER_MODE_NORMAL;
    public int notificationVolume = 5;

    public int getRingerMode() {
        return ringerMode;
    }

    public int getStreamVolume(int stream) {
        return stream == STREAM_NOTIFICATION ? notificationVolume : 7;
    }
}
