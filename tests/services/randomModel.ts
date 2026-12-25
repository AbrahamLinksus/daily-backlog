/** What the store should hold after actions and recorded taps, worked out on its own. */
import { addDays, type Clock24, type Day } from '../../src/domain/dates';
import type { RecordedAction } from '../../src/ports/native';
import type { StoredTask } from '../../src/ports/store';

export interface Row {
  title: string;
  notes: string;
  deadline: Day | null;
  day: Day | null;
  time: Clock24 | null;
  done: boolean;
  doneOn: Day | null;
  snoozedUntil: number | null;
  page: string | null;
}

export const MOVED = { done: false, doneOn: null, snoozedUntil: null };

export const rowOf = (t: StoredTask): Row => {
  const { title, notes, deadline, day, time, done, doneOn, snoozedUntil } = t;
  const page = t.notionPageId;
  return { title, notes, deadline, day, time, done, doneOn, snoozedUntil, page };
};

/** What a tap changes, or null when it no longer fits the task (LLD §4.2). */
function tapPatch(row: Row, tap: RecordedAction): Partial<Row> | null {
  if (tap.kind === 'reopen') return row.done ? { done: false, doneOn: null } : null;
  if (row.done) return null;
  if (tap.kind === 'snooze') return { snoozedUntil: tap.at + 3_600_000 };
  if (tap.kind === 'complete') return { done: true, doneOn: tap.tapDay };
  return { day: addDays(tap.tapDay, 1), snoozedUntil: null };
}

export class Model {
  tasks = new Map<string, Row>();
  queue = new Map<string, 'create' | 'update' | 'trash'>();
  gaveUpOn: Day | null = null;
  taps: RecordedAction[] = [];

  private queued(id: string): void {
    this.queue.set(id, this.tasks.get(id)?.page ? 'update' : 'create');
  }

  add(id: string, row: Row): void {
    this.tasks.set(id, row);
    this.queued(id);
  }

  change(id: string, patch: Partial<Row>): void {
    const row = this.tasks.get(id);
    if (!row) return;
    const differs = Object.entries(patch).filter(([k, v]) => row[k as keyof Row] !== v);
    Object.assign(row, patch);
    if (differs.some(([k]) => k !== 'snoozedUntil')) this.queued(id);
  }

  remove(id: string): void {
    const row = this.tasks.get(id);
    if (!row) return;
    if (row.page) this.queue.set(id, 'trash');
    else this.queue.delete(id);
    this.tasks.delete(id);
  }

  applyTaps(): void {
    for (const tap of this.taps) {
      const row = this.tasks.get(tap.taskId);
      const patch = row && tapPatch(row, tap);
      if (!row || !patch) continue;
      Object.assign(row, patch);
      if (tap.kind !== 'snooze') this.queued(tap.taskId);
    }
    this.taps = [];
  }

  /** The ids of the task reminders the plan should list. */
  reminders(): string[] {
    return [...this.tasks]
      .filter(([, t]) => !t.done && t.day !== null && t.time !== null && t.day !== this.gaveUpOn)
      .map(([id, t]) => `task:${id}:${t.day}T${t.time}`)
      .sort();
  }
}
