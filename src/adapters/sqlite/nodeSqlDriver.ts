/** The SqlDriver for tests, on Node's own SQLite. The app never imports it. */
import { DatabaseSync } from 'node:sqlite';

import type { SqlDriver, SqlTx, SqlValue } from '../../ports/sql';
import {
  asStoreError,
  BUSY_TIMEOUT_MS,
  connectionPragmas,
  isLocked,
  serialQueue,
} from './sqlSupport';

const RETRY_MS = 5;

const connect = (path: string, busyTimeoutMs: number): DatabaseSync => {
  const db = new DatabaseSync(path);
  db.exec(connectionPragmas(busyTimeoutMs));
  return db;
};

const select = <T>(db: DatabaseSync, sql: string, args: SqlValue[]): T[] =>
  db.prepare(sql).all(...args) as T[];

export class NodeSqlDriver implements SqlDriver {
  private readonly queue = serialQueue();
  private readonly reader: DatabaseSync;
  private readonly writer: DatabaseSync;

  constructor(
    path: string,
    private readonly busyTimeoutMs = BUSY_TIMEOUT_MS,
  ) {
    this.writer = connect(path, busyTimeoutMs);
    this.writer.exec('PRAGMA journal_mode=WAL');
    this.reader = connect(path, busyTimeoutMs);
  }

  read<T>(sql: string, args: SqlValue[] = []): Promise<T[]> {
    return asStoreError(async () => select<T>(this.reader, sql, args));
  }

  write<T>(work: (tx: SqlTx) => Promise<T>): Promise<T> {
    return this.queue(() => asStoreError(() => this.transact(work)));
  }

  close(): void {
    this.reader.close();
    this.writer.close();
  }

  private async transact<T>(work: (tx: SqlTx) => Promise<T>): Promise<T> {
    await this.begin();
    try {
      const result = await work({
        read: async <R>(sql: string, args: SqlValue[] = []) => select<R>(this.writer, sql, args),
        run: async (sql, args = []) => {
          this.writer.prepare(sql).run(...args);
        },
      });
      this.writer.exec('COMMIT');
      return result;
    } catch (error) {
      // SQLite may already have rolled back; the first error is the one to report.
      if (this.writer.isTransaction) this.writer.exec('ROLLBACK');
      throw error;
    }
  }

  /** Waits for the lock without blocking the thread, which the other writer may need. */
  private async begin(): Promise<void> {
    const deadline = performance.now() + this.busyTimeoutMs;
    this.writer.exec('PRAGMA busy_timeout=0');
    try {
      for (;;) {
        try {
          this.writer.exec('BEGIN IMMEDIATE');
          return;
        } catch (error) {
          if (!isLocked(error) || performance.now() >= deadline) throw error;
          await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
        }
      }
    } finally {
      this.writer.exec(`PRAGMA busy_timeout=${this.busyTimeoutMs}`);
    }
  }
}
