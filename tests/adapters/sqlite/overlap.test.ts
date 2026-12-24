/** Proof that two connections really contend, not merely take turns. */
import { describe, expect, it, jest } from '@jest/globals';
import { DatabaseSync } from 'node:sqlite';

import type { SqliteTaskStore } from '../../../src/adapters/sqlite/sqliteTaskStore';
import { DRIVERS, task, useSandbox } from './fixtures';

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** A promise and the function that resolves it. */
function gate() {
  let open = (): void => undefined;
  const passed = new Promise<void>((resolve) => {
    open = resolve;
  });
  return { open, passed };
}

/** Adds `mark` to the notes; `during` runs between the read and the write. */
const append = (store: SqliteTaskStore, mark: string, during: () => Promise<unknown>) =>
  store.mutate(async (tx) => {
    const current = await tx.get(task().id);
    await during();
    if (current) await tx.put({ ...current, notes: current.notes + mark });
  });

function writeLockIsTaken(path: string): boolean {
  const probe = new DatabaseSync(path);
  try {
    probe.exec('BEGIN IMMEDIATE');
    probe.exec('ROLLBACK');
    return false;
  } catch {
    return true;
  } finally {
    probe.close();
  }
}

async function twoStores(box: ReturnType<typeof useSandbox>) {
  const first = await box().store();
  const second = await box().store();
  await first.mutate((tx) => tx.put(task()));
  return { first, second };
}

describe.each(DRIVERS)('overlapping writers on %s', (_name, open) => {
  const box = useSandbox(open);

  it('mutate while another connection holds the lock waits, then keeps both changes', async () => {
    const { first, second } = await twoStores(box);
    const inside = gate();
    const release = gate();
    const held = append(first, 'a', async () => {
      inside.open();
      await release.passed;
    });
    await inside.passed;
    const during = jest.fn(async () => undefined);
    const waiting = append(second, 'b', during);
    await pause(60);
    const whileHeld = [writeLockIsTaken(box().path), during.mock.calls.length];

    release.open();
    await Promise.all([held, waiting]);

    expect(whileHeld).toEqual([true, 0]);
    expect((await second.all())[0]?.notes).toBe('ab');
  });

  it('mutate from two connections at once is refused the lock at least once', async () => {
    const { first, second } = await twoStores(box);
    const exec = jest.spyOn(DatabaseSync.prototype, 'exec');

    await Promise.all([append(first, 'a', () => pause(20)), append(second, 'b', () => pause(20))]);

    const refused = exec.mock.results.filter(
      (result, i) => result.type === 'throw' && exec.mock.calls[i]?.[0] === 'BEGIN IMMEDIATE',
    );
    exec.mockRestore();
    expect(refused.length).toBeGreaterThan(0);
    expect([...((await first.all())[0]?.notes ?? '')].sort()).toEqual(['a', 'b']);
  });
});

describe.each(DRIVERS)('overlapping work on %s', (_name, open) => {
  const box = useSandbox(open);

  it('markActionApplied for one action on two connections at once changes once', async () => {
    const { first, second } = await twoStores(box);
    const apply = (store: SqliteTaskStore) =>
      store.mutate(async (tx) => {
        const fresh = await tx.markActionApplied('00000000-action');
        const current = await tx.get(task().id);
        await pause(10);
        if (fresh && current) await tx.put({ ...current, notes: `${current.notes}x` });
        return fresh;
      });

    const results = await Promise.all([apply(first), apply(second)]);

    expect(results.sort()).toEqual([false, true]);
    expect((await first.all())[0]?.notes).toBe('x');
  });

  it('all while a change is uncommitted shows the old data', async () => {
    const { first, second } = await twoStores(box);
    let seen: string[] = [];

    await append(first, 'a', async () => undefined);
    await first.mutate(async (tx) => {
      await tx.put(task({ notes: 'new' }));
      seen = (await second.all()).map((t) => t.notes);
    });

    expect(seen).toEqual(['a']);
  });
});
