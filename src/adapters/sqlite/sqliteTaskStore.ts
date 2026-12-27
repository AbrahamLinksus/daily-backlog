import type { Settings } from '../../domain/settings';
import type { Task } from '../../domain/task';
import type { ClockPort } from '../../ports/clock';
import type { SqlDriver } from '../../ports/sql';
import type { TaskStore, TaskTx, TaskView } from '../../ports/store';
import { migrate } from './migrations';
import { readSetting, SqliteTaskTx } from './sqliteTaskTx';
import type { Row } from './rowFields';
import { toTask } from './taskRow';

export class SqliteTaskStore implements TaskStore {
  private readonly listeners = new Set<() => void>();

  private constructor(
    private readonly driver: SqlDriver,
    private readonly clock: ClockPort,
  ) {}

  /** Brings the schema up to date first. */
  static async open(d: { driver: SqlDriver; clock: ClockPort }): Promise<SqliteTaskStore> {
    await migrate(d.driver);
    return new SqliteTaskStore(d.driver, d.clock);
  }

  async all(): Promise<Task[]> {
    return (await this.driver.read<Row>('SELECT * FROM tasks')).map(toTask);
  }

  async storeSeq(): Promise<number> {
    const [row] = await this.driver.read<{ value: number }>(
      "SELECT value FROM meta WHERE key = 'store_seq'",
    );
    return row?.value ?? 0;
  }

  setting<K extends keyof Settings>(k: K): Promise<Settings[K]> {
    return readSetting(this.driver, k);
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /** In the writers' queue, so that no change comes between two of the reads. */
  view<T>(work: (view: TaskView) => Promise<T>): Promise<T> {
    return this.driver.write((tx) => work(new SqliteTaskTx(tx, this.clock)));
  }

  async mutate<T>(work: (tx: TaskTx) => Promise<T>): Promise<T> {
    const result = await this.driver.write(async (tx) => {
      const value = await work(new SqliteTaskTx(tx, this.clock));
      await tx.run("UPDATE meta SET value = value + 1 WHERE key = 'store_seq'");
      return value;
    });
    // Queued, so a listener that throws cannot make a saved change look failed.
    this.listeners.forEach((listener) =>
      queueMicrotask(() => {
        if (this.listeners.has(listener)) listener();
      }),
    );
    return result;
  }
}
