import { describe, expect, it, jest } from '@jest/globals';
import { DatabaseSync } from 'node:sqlite';

import { NodeSqlDriver } from '../../../src/adapters/sqlite/nodeSqlDriver';
import { SqliteTaskStore } from '../../../src/adapters/sqlite/sqliteTaskStore';
import { StoreBusyError } from '../../../src/domain/errors';
import { DRIVERS, fixedClock, sandbox, task, useSandbox } from './fixtures';

/** Holds the write lock from outside the store until the returned function is called. */
function lock(path: string): () => void {
  const db = new DatabaseSync(path);
  db.exec('BEGIN IMMEDIATE');
  return () => {
    db.exec('ROLLBACK');
    db.close();
  };
}

describe.each(DRIVERS)('TaskStore busy on %s', (_name, open) => {
  const box = useSandbox(open);

  it('mutate when the lock is freed in time saves the change', async () => {
    const store = await box().store();
    const unlock = lock(box().path);

    const saving = store.mutate((tx) => tx.put(task()));
    setTimeout(unlock, 80);
    await saving;

    expect(await store.all()).toEqual([task()]);
  });

  it('mutate when the lock is never freed throws StoreBusyError and saves nothing', async () => {
    const store = await box().store();
    const listener = jest.fn();
    store.subscribe(listener);
    const unlock = lock(box().path);

    await expect(store.mutate((tx) => tx.put(task()))).rejects.toThrow(StoreBusyError);
    const during = [await store.all(), await store.storeSeq(), listener.mock.calls.length];
    unlock();
    await store.mutate((tx) => tx.put(task()));

    expect(during).toEqual([[], 0, 0]);
    expect(await store.storeSeq()).toBe(1);
  }, 30_000);
});

describe('NodeSqlDriver after a busy failure', () => {
  it('write when the lock is freed afterwards succeeds on the same connection', async () => {
    const box = sandbox(async () => Promise.reject(new Error('unused')));
    const driver = new NodeSqlDriver(box.path, 30);
    const store = await SqliteTaskStore.open({ driver, clock: fixedClock });
    const unlock = lock(box.path);

    await expect(store.mutate((tx) => tx.put(task()))).rejects.toThrow(StoreBusyError);
    unlock();
    await store.mutate((tx) => tx.put(task()));

    expect(await store.all()).toEqual([task()]);
    driver.close();
    box.dispose();
  });
});
