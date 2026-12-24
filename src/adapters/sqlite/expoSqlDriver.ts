import type { SqlDriver, SqlTx, SqlValue } from '../../ports/sql';
import { asStoreError, BUSY_TIMEOUT_MS, connectionPragmas, serialQueue } from './sqlSupport';

/** The part of expo-sqlite's database that the driver uses. */
export interface ExpoConnection {
  execAsync(sql: string): Promise<void>;
  getAllAsync<T>(sql: string, args: SqlValue[]): Promise<T[]>;
  runAsync(sql: string, args: SqlValue[]): Promise<unknown>;
}
export interface ExpoDatabase extends ExpoConnection {
  withExclusiveTransactionAsync(work: (txn: ExpoConnection) => Promise<void>): Promise<void>;
}

/**
 * The library opens a new connection and a deferred BEGIN. That transaction is ended so the
 * connection can be set up (`foreign_keys` cannot change inside one), then restarted holding the
 * write lock from the start: a deferred read-then-write fails at once if another writer got in.
 */
const RESTART_AS_WRITER = `COMMIT; ${connectionPragmas(BUSY_TIMEOUT_MS)}; BEGIN IMMEDIATE`;

const asTx = (connection: ExpoConnection): SqlTx => ({
  read: <T>(sql: string, args: SqlValue[] = []) => connection.getAllAsync<T>(sql, args),
  run: async (sql, args = []) => {
    await connection.runAsync(sql, args);
  },
});

export class ExpoSqlDriver implements SqlDriver {
  private readonly writes = serialQueue();
  /**
   * Reads take turns: they share one connection, and a read that overlaps another gets the older
   * one's snapshot. Their own queue, so a read never waits for a write.
   */
  private readonly reads = serialQueue();

  private constructor(private readonly db: ExpoDatabase) {}

  static async open(db: ExpoDatabase): Promise<ExpoSqlDriver> {
    await asStoreError(() =>
      db.execAsync(`${connectionPragmas(BUSY_TIMEOUT_MS)}; PRAGMA journal_mode=WAL`),
    );
    return new ExpoSqlDriver(db);
  }

  read<T>(sql: string, args: SqlValue[] = []): Promise<T[]> {
    return this.reads(() => asStoreError(() => this.db.getAllAsync<T>(sql, args)));
  }

  write<T>(work: (tx: SqlTx) => Promise<T>): Promise<T> {
    return this.writes(() => asStoreError(() => this.transact(work)));
  }

  private async transact<T>(work: (tx: SqlTx) => Promise<T>): Promise<T> {
    const results: T[] = [];
    await this.db.withExclusiveTransactionAsync(async (txn) => {
      await txn.execAsync(RESTART_AS_WRITER);
      results.push(await work(asTx(txn)));
    });
    return results[0] as T;
  }
}
