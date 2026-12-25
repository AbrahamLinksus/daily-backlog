package android.widget;

import android.app.PendingIntent;
import android.graphics.Bitmap;
import java.util.HashMap;
import java.util.Map;

/**
 * A test stand-in for the widget's views, which only throw on a PC. It keeps the text put into
 * each view and which views are shown. Only what the walk calls is here.
 */
public class RemoteViews {
    public final Map<Integer, String> texts = new HashMap<>();

    public final Map<Integer, Integer> visibility = new HashMap<>();

    public RemoteViews(String packageName, int layoutId) {}

    public void setTextViewText(int viewId, CharSequence text) {
        texts.put(viewId, String.valueOf(text));
    }

    public void setViewVisibility(int viewId, int value) {
        visibility.put(viewId, value);
    }

    public void setImageViewResource(int viewId, int srcId) {}

    public void setImageViewBitmap(int viewId, Bitmap bitmap) {}

    public void setOnClickPendingIntent(int viewId, PendingIntent intent) {}
}
