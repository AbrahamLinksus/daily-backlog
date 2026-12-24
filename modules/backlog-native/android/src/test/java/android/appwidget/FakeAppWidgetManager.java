package android.appwidget;

import android.content.ComponentName;
import android.widget.RemoteViews;

/** A test stand-in for the home screen, with the given widgets placed on it. */
public class FakeAppWidgetManager extends AppWidgetManager {
    private final int[] ids;
    public int asked;

    public FakeAppWidgetManager(int... ids) {
        this.ids = ids;
    }

    @Override
    public int[] getAppWidgetIds(ComponentName provider) {
        asked++;
        return ids;
    }

    @Override
    public void updateAppWidget(int id, RemoteViews views) {}
}
