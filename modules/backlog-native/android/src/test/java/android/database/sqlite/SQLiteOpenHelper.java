package android.database.sqlite;

import android.content.Context;

/** A test stand-in: one in-memory database for each helper. */
public abstract class SQLiteOpenHelper {
    private SQLiteDatabase database;

    public SQLiteOpenHelper(Context context, String name, SQLiteDatabase.CursorFactory f, int v) {}

    public abstract void onCreate(SQLiteDatabase db);

    public abstract void onUpgrade(SQLiteDatabase db, int oldVersion, int newVersion);

    public SQLiteDatabase getWritableDatabase() {
        if (database == null) {
            database = new SQLiteDatabase();
            onCreate(database);
        }
        return database;
    }
}
