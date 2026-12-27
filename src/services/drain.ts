/** Applies the taps Kotlin recorded to the task store (LLD §4.2, §4.4). */
import { SNOOZE_MS } from '../domain/alarmPlan';
import { addDays } from '../domain/dates';
import type { ClockPort } from '../ports/clock';
import type { Logger } from '../ports/logger';
import type { NativeBridge, RecordedAction } from '../ports/native';
import type { StoredTask, TaskStore, TaskTx } from '../ports/store';

/** Null when the action no longer fits the task. */
type Change = (t: StoredTask, a: RecordedAction) => StoredTask | null;

/**
 * When the task last changed, or 0 for a time later than now: the clock ran ahead then, and such
 * a time says nothing about what came first.
 */
export const lastChange = (t: StoredTask, nowMs: number): number =>
  t.changedAt > nowMs ? 0 : t.changedAt;

const CHANGES: Record<RecordedAction['kind'], Change> = {
  complete: (t, a) => (t.done ? null : { ...t, done: true, doneOn: a.tapDay }),
  reopen: (t) => (t.done ? { ...t, done: false, doneOn: null } : null),
  snooze: (t, a) => (t.done ? null : { ...t, snoozedUntil: a.at + SNOOZE_MS }),
  tomorrow: (t, a) => (t.done ? null : { ...t, day: addDays(a.tapDay, 1), snoozedUntil: null }),
};

export interface Drained {
  /** Actions applied now, and whether any of them changed a task. */
  applied: number;
  changed: boolean;
  /** The last action seen and every id that is safe to acknowledge. */
  seq: number;
  ids: string[];
}

export class ActionDrain {
  constructor(
    private readonly d: {
      store: TaskStore;
      bridge: NativeBridge;
      logger: Logger;
      clock: ClockPort;
      /** Told after a drain that changed a task, so that the change is sent. */
      onChanged?: () => void;
    },
  ) {}

  /** In `seq` order, each in one transaction with the mark that stops it happening twice. */
  async drain(): Promise<Drained> {
    const { seq, actions } = await this.d.bridge.readActions();
    let applied = 0;
    let changed = false;
    for (const action of [...actions].sort((a, b) => a.seq - b.seq)) {
      const outcome = await this.d.store.mutate((tx) => this.apply(tx, action));
      if (outcome === 'seen') continue;
      applied += 1;
      changed ||= outcome === 'changed';
      const { kind, from, taskId, at } = action;
      this.d.logger.log('action', { kind, from, taskId, tappedAt: at, outcome });
    }
    if (changed) this.d.onChanged?.();
    return { applied, changed, seq, ids: actions.map((a) => a.id) };
  }

  private async apply(tx: TaskTx, action: RecordedAction): Promise<'seen' | 'moot' | 'changed'> {
    if (!(await tx.markActionApplied(action.id))) return 'seen';
    const task = await tx.get(action.taskId);
    if (!task) return 'moot';
    const last = lastChange(task, this.d.clock.now().ms);
    // A move tapped before the task's last change would undo that change.
    if (action.kind === 'tomorrow' && action.at < last) return 'moot';
    const next = CHANGES[action.kind](task, action);
    if (!next) return 'moot';
    const at = Math.max(last, action.at);
    await tx.put({ ...next, changedAt: at });
    // A snooze is kept on the phone only.
    if (action.kind !== 'snooze') await tx.enqueue(next.id, 'update', at);
    return 'changed';
  }
}
