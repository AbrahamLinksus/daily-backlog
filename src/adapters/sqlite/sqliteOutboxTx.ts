/** The send queue inside one transaction. */
import { StoreDataError } from '../../domain/errors';
import type { SqlTx } from '../../ports/sql';
import type { OutboxEntry, OutboxTx } from '../../ports/store';
import { mergeEdit, type Edit, type EditedTask } from './outboxMerge';
import { toEntry, updateEntry, upsertEntry } from './outboxRow';
import { int, optional, text, type Row } from './rowFields';

export class SqliteOutboxTx implements OutboxTx {
  constructor(private readonly tx: SqlTx) {}

  async all(): Promise<OutboxEntry[]> {
    return (await this.tx.read<Row>('SELECT * FROM outbox ORDER BY seq')).map(toEntry);
  }

  async get(taskId: string): Promise<OutboxEntry | null> {
    const [row] = await this.tx.read<Row>('SELECT * FROM outbox WHERE task_id = ?', [taskId]);
    return row ? toEntry(row) : null;
  }

  async update(entry: OutboxEntry): Promise<void> {
    const { sql, args } = updateEntry(entry);
    await this.tx.run(sql, args);
  }

  async remove(taskId: string): Promise<void> {
    await this.tx.run('DELETE FROM outbox WHERE task_id = ?', [taskId]);
  }

  /** `TaskTx.enqueue`: counts the edit on the task and folds it into the task's one row. */
  async enqueue(edit: Edit): Promise<void> {
    const task = await this.edited(edit.taskId);
    const next = mergeEdit(await this.get(edit.taskId), task, edit);
    if (!next) return this.remove(edit.taskId);
    await this.tx.run('UPDATE tasks SET local_rev = ? WHERE id = ?', [next.rev, edit.taskId]);
    if (next.op === 'create' && task.pageId !== null) {
      await this.tx.run('UPDATE tasks SET notion_page_id = NULL WHERE id = ?', [edit.taskId]);
    }
    const { sql, args } = upsertEntry(next);
    await this.tx.run(sql, args);
  }

  private async edited(taskId: string): Promise<EditedTask> {
    const [row] = await this.tx.read<Row>(
      'SELECT notion_page_id, local_rev FROM tasks WHERE id = ?',
      [taskId],
    );
    if (!row) throw new StoreDataError('A change was queued for a task that has no row.');
    return {
      pageId: optional(row, 'notion_page_id', text),
      localRev: int(row, 'local_rev'),
    };
  }
}
