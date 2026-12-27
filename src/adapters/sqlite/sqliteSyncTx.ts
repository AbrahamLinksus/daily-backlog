/** The sync's columns of `tasks` and its numbers in `meta`, inside one transaction. */
import { StoreDataError } from '../../domain/errors';
import type { SqlTx } from '../../ports/sql';
import type { SyncMark, SyncRecord, SyncTx } from '../../ports/store';
import { int, optional, type Row } from './rowFields';
import { toSyncRecord, toSyncColumns } from './syncRow';

const KEYS: Readonly<Record<SyncMark, string>> = {
  lease: 'sync_lease',
  asked_empty: 'sync_asked_empty',
  kept_empty: 'sync_kept_empty',
};

export class SqliteSyncTx implements SyncTx {
  constructor(private readonly tx: SqlTx) {}

  async record(taskId: string): Promise<SyncRecord | null> {
    const [row] = await this.tx.read<Row>(
      'SELECT base_json, remote_edited_at, missing_since FROM tasks WHERE id = ?',
      [taskId],
    );
    if (!row) return { base: null, remoteEditedAt: null, missingSince: null };
    try {
      return toSyncRecord(row);
    } catch (error) {
      if (error instanceof StoreDataError) return null;
      throw error;
    }
  }

  async setRecord(taskId: string, record: SyncRecord): Promise<void> {
    await this.tx.run(
      'UPDATE tasks SET base_json = ?, remote_edited_at = ?, missing_since = ? WHERE id = ?',
      [...toSyncColumns(record), taskId],
    );
  }

  async mark(name: SyncMark): Promise<number | null> {
    const [row] = await this.tx.read<Row>('SELECT value FROM meta WHERE key = ?', [KEYS[name]]);
    return row ? optional(row, 'value', int) : null;
  }

  async setMark(name: SyncMark, value: number | null): Promise<void> {
    if (value === null) {
      await this.tx.run('DELETE FROM meta WHERE key = ?', [KEYS[name]]);
      return;
    }
    await this.tx.run(
      `INSERT INTO meta (key, value) VALUES (?, ?)
        ON CONFLICT (key) DO UPDATE SET value = excluded.value`,
      [KEYS[name], value],
    );
  }
}
