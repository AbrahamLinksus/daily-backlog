package app.dailybacklog.nativekit.store

import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper

private const val NAME = "backlog_native.db"
private const val VERSION = 1

private val SCHEMA =
    listOf(
        "CREATE TABLE actions (seq INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT NOT NULL UNIQUE, " +
            "kind TEXT NOT NULL, task_id TEXT NOT NULL, at INTEGER NOT NULL, " +
            "tap_day TEXT NOT NULL, source TEXT NOT NULL)",
        "CREATE TABLE alarms (id TEXT PRIMARY KEY, kind TEXT NOT NULL, task_id TEXT, wall TEXT, " +
            "epoch_ms INTEGER, payload_json TEXT NOT NULL, state TEXT NOT NULL)",
        "CREATE TABLE undo (task_id TEXT PRIMARY KEY, until_ms INTEGER NOT NULL)",
        "CREATE TABLE kv (key TEXT PRIMARY KEY, value TEXT NOT NULL)",
    )

/** `backlog_native.db`, opened only by Kotlin (docs/LLD.md section 13.3). */
class NativeDb private constructor(
    context: Context,
) : SQLiteOpenHelper(context, NAME, null, VERSION) {
    override fun onCreate(db: SQLiteDatabase) {
        SCHEMA.forEach(db::execSQL)
    }

    override fun onUpgrade(
        db: SQLiteDatabase,
        oldVersion: Int,
        newVersion: Int,
    ) = error("no migration from $oldVersion")

    /** One transaction: everything [work] writes is saved together or not at all. */
    fun <T> write(work: (SQLiteDatabase) -> T): T {
        val db = writableDatabase
        db.beginTransaction()
        try {
            val result = work(db)
            db.setTransactionSuccessful()
            return result
        } finally {
            db.endTransaction()
        }
    }

    companion object {
        @Volatile
        private var instance: NativeDb? = null

        /** One helper per process, so receivers and the module never lock each other out. */
        fun of(context: Context): NativeDb =
            instance ?: synchronized(this) {
                instance ?: NativeDb(context.applicationContext).also { instance = it }
            }
    }
}
