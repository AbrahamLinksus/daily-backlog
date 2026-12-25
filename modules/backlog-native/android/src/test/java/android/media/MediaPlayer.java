package android.media;

import android.content.Context;
import android.net.Uri;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;

/** A test stand-in for the Android class. It keeps what was asked of it; nothing is heard. */
public class MediaPlayer {
    public interface OnCompletionListener {
        void onCompletion(MediaPlayer player);
    }

    public interface OnErrorListener {
        boolean onError(MediaPlayer player, int what, int extra);
    }

    /** Every player made since a test last cleared it. */
    public static final List<MediaPlayer> made = new ArrayList<>();

    public static boolean failsToPrepare;

    public AudioAttributes attributes;
    public Uri source;
    public OnCompletionListener completion;
    public OnErrorListener error;
    public boolean started;
    public int releases;

    public MediaPlayer() {
        made.add(this);
    }

    public void setAudioAttributes(AudioAttributes given) {
        attributes = given;
    }

    public void setDataSource(Context context, Uri uri) throws IOException {
        source = uri;
    }

    public void setOnCompletionListener(OnCompletionListener listener) {
        completion = listener;
    }

    public void setOnErrorListener(OnErrorListener listener) {
        error = listener;
    }

    public void prepare() throws IOException {
        if (failsToPrepare) {
            throw new IOException("made up");
        }
    }

    public void start() {
        started = true;
    }

    public void release() {
        releases++;
    }
}
