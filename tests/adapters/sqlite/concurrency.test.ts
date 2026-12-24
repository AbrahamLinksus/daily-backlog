import { describe, expect, it } from '@jest/globals';

import { NodeSqlDriver } from '../../../src/adapters/sqlite/nodeSqlDriver';
import { StoreBusyError } from '../../../src/domain/errors';
import type { SqliteTaskStore } from '../../../src/adapters/sqlite/sqliteTaskStore';
import { DRIVERS, sandbox, task, useSandbox } from './fixtures';

const WRITES = 15;

/** Read, wait, change, write: a lost update shows up as a missing mark. */
const append = (store: SqliteTaskStore, mark: string) =>
  store.mutate(async (tx) => {
    const current = await tx.get(task().id);
    await new Promise((resolve) => setTimeout(resolve, 1));
    if (current) await tx.put({ ...current, notes: current.notes + mark });
  });

describe.each(DRIVERS)('two connections on %s', (_name, open) => {
  const box = useSandbox(open);

  it('mutate when both write at once loses no change', async () => {
    const first = await box().store();
    const second = await box().store();
    await first.mutate((tx) => tx.put(task()));
    const writes = Array.from({ length: WRITES }, () => [
      append(first, 'a'),
      append(second, 'b'),
    ]).flat();

    await Promise.all(writes);

    const notes = (await first.all())[0]?.notes ?? '';
    expect([notes.split('a').length - 1, notes.split('b').length - 1]).toEqual([WRITES, WRITES]);
    expect(await second.storeSeq()).toBe(2 * WRITES + 1);
  });
});

describe('NodeSqlDriver busy', () => {
  it('write when the lock is held too long throws StoreBusyError', async () => {
    const box = sandbox(async () => Promise.reject(new Error('unused')));
    const holder = new NodeSqlDriver(box.path);
    const waiter = new NodeSqlDriver(box.path, 30);

    await holder.write(async () => {
      await expect(waiter.write(async () => 'never')).rejects.toThrow(StoreBusyError);
    });

    holder.close();
    waiter.close();
    box.dispose();
  });
});
