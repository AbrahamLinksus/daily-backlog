/** expo-sqlite's behaviour, as far as the driver uses it, on Node's own SQLite. */
import { DatabaseSync } from 'node:sqlite';

import type { ExpoConnection, ExpoDatabase } from '../../../src/adapters/sqlite/expoSqlDriver';
import type { SqlValue } from '../../../src/ports/sql';

const TAKE_LOCK = 'BEGIN IMMEDIATE';

/** Waits without blocking the one test thread; on the phone SQLite waits on its own thread. */
async function takeLock(db: DatabaseSync): Promise<void> {
  db.exec('PRAGMA busy_timeout=0');
  for (let tries = 0; ; tries += 1) {
    try {
      db.exec(TAKE_LOCK);
      return;
    } catch (error) {
      if (tries > 500) throw error;
      await new Promise((resolve) => setTimeout(resolve, 2));
    }
  }
}

const connection = (db: DatabaseSync): ExpoConnection => ({
  execAsync: async (sql) => {
    if (!sql.endsWith(TAKE_LOCK)) return db.exec(sql);
    db.exec(sql.slice(0, -TAKE_LOCK.length));
    await takeLock(db);
  },
  getAllAsync: async <T>(sql: string, args: SqlValue[]) => db.prepare(sql).all(...args) as T[],
  runAsync: async (sql, args) => db.prepare(sql).run(...args),
});

async function exclusive(path: string, work: (txn: ExpoConnection) => Promise<void>) {
  const db = new DatabaseSync(path);
  try {
    db.exec('BEGIN');
    await work(connection(db));
    db.exec('COMMIT');
  } catch (error) {
    if (db.isTransaction) db.exec('ROLLBACK');
    throw error;
  } finally {
    db.close();
  }
}

export function fakeExpoDatabase(path: string): ExpoDatabase & { close(): void } {
  const main = new DatabaseSync(path);
  return {
    ...connection(main),
    withExclusiveTransactionAsync: (work) => exclusive(path, work),
    close: () => main.close(),
  };
}
