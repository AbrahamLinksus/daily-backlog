package android.appwidget;

import android.app.PendingIntent;
import android.content.ComponentName;
import android.os.Bundle;

/** A test stand-in for a launcher asked to add a widget. A null makes that call of Android throw. */
public class FakePinningManager extends AppWidgetManager {
    private final Boolean supported;
    private final Boolean answer;
    public int asked;

    public FakePinningManager(Boolean supported, Boolean answer) {
        this.supported = supported;
        this.answer = answer;
    }

    @Override
    public boolean isRequestPinAppWidgetSupported() {
        if (supported == null) throw new IllegalStateException("no service");
        return supported;
    }

    @Override
    public boolean requestPinAppWidget(
            ComponentName provider, Bundle extras, PendingIntent successCallback) {
        asked++;
        if (answer == null) throw new IllegalStateException("not in front");
        return answer;
    }
}
