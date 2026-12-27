import type { Settings } from '../../domain/settings';
import type { ClockPort } from '../../ports/clock';
import type { SqlTx } from '../../ports/sql';
import type { OutboxOp, StoredTask, TaskTx } from '../../ports/store';
import type { Row } from './rowFields';
import { decodeSetting } from './settingsCodec';
import { SqliteOutboxTx } from './sqliteOutboxTx';
import { SqliteSyncTx } from './sqliteSyncTx';
import { toTask, upsertTask } from './taskRow';

export async function readSetting<K extends keyof Settings>(
  from: Pick<SqlTx, 'read'>,
  key: K,
): Promise<Settings[K]> {
  const [row] = await from.read<{ value_json: string }>(
    'SELECT value_json FROM settings WHERE key = ?',
    [key],
  );
  return decodeSetting(key, row?.value_json);
}

export async function writeSetting<K extends keyof Settings>(
  to: Pick<SqlTx, 'run'>,
  key: K,
  value: Settings[K],
): Promise<void> {
  await to.run(
    `INSERT INTO settings (key, value_json) VALUES (?, ?)
      ON CONFLICT (key) DO UPDATE SET value_json = excluded.value_json`,
    [key, JSON.stringify(value)],
  );
}

/** The store's operations inside one transaction. */
export class SqliteTaskTx implements TaskTx {
  readonly outbox: SqliteOutboxTx;
  readonly sync: SqliteSyncTx;

  constructor(
    private readonly tx: SqlTx,
    private readonly clock: ClockPort,
  ) {
    this.outbox = new SqliteOutboxTx(tx);
    this.sync = new SqliteSyncTx(tx);
  }

  async get(id: string): Promise<StoredTask | null> {
    const [row] = await this.tx.read<Row>('SELECT * FROM tasks WHERE id = ?', [id]);
    return row ? toTask(row) : null;
  }

  async all(): Promise<StoredTask[]> {
    return (await this.tx.read<Row>('SELECT * FROM tasks')).map(toTask);
  }

  async put(t: StoredTask): Promise<void> {
    const { sql, args } = upsertTask(t);
    await this.tx.run(sql, args);
  }

  async remove(id: string): Promise<void> {
    await this.tx.run('DELETE FROM tasks WHERE id = ?', [id]);
  }

  enqueue(taskId: string, op: OutboxOp, at: number, full = false): Promise<void> {
    return this.outbox.enqueue({ taskId, op, at, full });
  }

  async markActionApplied(actionId: string): Promise<boolean> {
    const found = await this.tx.read('SELECT 1 FROM applied_actions WHERE id = ?', [actionId]);
    if (found.length > 0) return false;
    await this.tx.run('INSERT INTO applied_actions (id, at) VALUES (?, ?)', [
      actionId,
      this.clock.now().ms,
    ]);
    return true;
  }

  getSetting<K extends keyof Settings>(k: K): Promise<Settings[K]> {
    return readSetting(this.tx, k);
  }

  setSetting<K extends keyof Settings>(k: K, v: Settings[K]): Promise<void> {
    return writeSetting(this.tx, k, v);
  }
}
