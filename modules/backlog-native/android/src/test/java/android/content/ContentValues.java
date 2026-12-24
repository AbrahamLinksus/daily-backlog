package android.content;

import java.util.LinkedHashMap;
import java.util.Map;

/** A test stand-in for one row's values. */
public final class ContentValues {
    private final Map<String, Object> values = new LinkedHashMap<>();

    public void put(String key, String value) {
        values.put(key, value);
    }

    public void put(String key, Long value) {
        values.put(key, value);
    }

    public Map<String, Object> map() {
        return values;
    }
}
