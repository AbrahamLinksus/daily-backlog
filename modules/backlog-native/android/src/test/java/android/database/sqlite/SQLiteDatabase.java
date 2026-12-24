package android.database.sqlite;

import android.content.ContentValues;
import android.database.Cursor;
import java.lang.reflect.Proxy;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * A test stand-in for the phone's database, kept in memory. It knows only the statements the
 * native store sends, and fails on any other. An unsuccessful transaction is undone.
 */
public final class SQLiteDatabase {
    public interface CursorFactory {}

    private Map<String, List<Map<String, Object>>> tables = new HashMap<>();
    private Map<String, List<Map<String, Object>>> before;
    private boolean successful;
    private long seq;

    public void execSQL(String sql) {}

    public void beginTransaction() {
        before = new HashMap<>();
        tables.forEach((name, rows) -> before.put(name, new ArrayList<>(rows)));
        successful = false;
    }

    public void setTransactionSuccessful() {
        successful = true;
    }

    public void endTransaction() {
        if (!successful) tables = before;
    }

    private List<Map<String, Object>> table(String name) {
        return tables.computeIfAbsent(name, ignored -> new ArrayList<>());
    }

    private static String key(String table) {
        switch (table) {
            case "undo": return "task_id";
            case "kv": return "key";
            default: return "id";
        }
    }

    public long insertOrThrow(String table, String nullColumn, ContentValues values) {
        Map<String, Object> row = new LinkedHashMap<>(values.map());
        for (Map<String, Object> other : table(table)) {
            if (other.get(key(table)).equals(row.get(key(table)))) {
                throw new IllegalStateException("not unique in " + table);
            }
        }
        if (table.equals("actions")) row.put("seq", ++seq);
        table(table).add(row);
        return table(table).size();
    }

    public long replaceOrThrow(String table, String nullColumn, ContentValues values) {
        table(table).removeIf(row -> row.get(key(table)).equals(values.map().get(key(table))));
        return insertOrThrow(table, nullColumn, values);
    }

    public int delete(String table, String where, String[] args) {
        int size = table(table).size();
        if (where == null) {
            table(table).clear();
        } else if (where.equals("until_ms <= ?")) {
            table(table).removeIf(row -> (Long) row.get("until_ms") <= Long.parseLong(args[0]));
        } else if (where.equals("id = ?") || where.equals("task_id = ?")) {
            String column = where.substring(0, where.indexOf(' '));
            table(table).removeIf(row -> row.get(column).equals(args[0]));
        } else {
            throw new UnsupportedOperationException(where);
        }
        return size - table(table).size();
    }

    public Cursor rawQuery(String sql, String[] args) {
        String[] words = sql.substring("SELECT ".length()).split(" FROM ");
        String[] columns = words[0].split(", ");
        String table = words[1].split(" ")[0];
        List<Map<String, Object>> rows = new ArrayList<>(table(table));
        if (sql.endsWith("WHERE key = ?")) rows.removeIf(row -> !row.get("key").equals(args[0]));
        if (sql.endsWith("ORDER BY seq")) {
            rows.sort(Comparator.comparing(row -> (Long) row.get("seq")));
        }
        int[] at = {-1};
        return (Cursor) Proxy.newProxyInstance(
            Cursor.class.getClassLoader(),
            new Class<?>[] {Cursor.class},
            (proxy, method, given) -> {
                switch (method.getName()) {
                    case "moveToNext": return ++at[0] < rows.size();
                    case "moveToFirst": at[0] = 0; return !rows.isEmpty();
                    case "getString":
                    case "getLong": return rows.get(at[0]).get(columns[(Integer) given[0]]);
                    case "close": return null;
                    default: throw new UnsupportedOperationException(method.getName());
                }
            });
    }
}
