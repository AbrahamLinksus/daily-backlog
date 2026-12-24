import { afterEach, beforeEach, describe, expect, it } from '@jest/globals';
import { DatabaseSync } from 'node:sqlite';

import { ExpoSqlDriver, type ExpoDatabase } from '../../../src/adapters/sqlite/expoSqlDriver';
import { SqliteTaskStore } from '../../../src/adapters/sqlite/sqliteTaskStore';
import type { SqlValue } from '../../../src/ports/sql';
import { fakeExpoDatabase } from './fakeExpoDatabase';
import { fixedClock, openFakeExpo, sandbox, task } from './fixtures';

const gate = () => {
  let open = (): void => undefined;
  const passed = new Promise<void>((resolve) => (open = resolve));
  return { open, passed };
};

/**
 * The library reads in several native calls, so a statement stays active between them. Here the
 * first read on the main connection stops after its first row until it is released.
 */
function pausingDatabase(path: string) {
  const fake = fakeExpoDatabase(path);
  const main = new DatabaseSync(path);
  const paused = gate();
  const release = gate();
  let first = true;
  const getAllAsync = async <T>(sql: string, args: SqlValue[]): Promise<T[]> => {
    const pause = first;
    first = false;
    const rows: T[] = [];
    for (const row of main.prepare(sql).iterate(...args)) {
      rows.push(row as T);
      if (pause && rows.length === 1) {
        paused.open();
        await release.passed;
      }
    }
    return rows;
  };
  const db: ExpoDatabase = { ...fake, getAllAsync };
  const close = () => (main.close(), fake.close());
  return { db, paused: paused.passed, release: release.open, close };
}

/** A store over the pausing database, holding one task, for every test of the `describe`. */
function usePausedStore() {
  const current = {} as { store: SqliteTaskStore; paused: ReturnType<typeof pausingDatabase> };
  let box: ReturnType<typeof sandbox>;
  beforeEach(async () => {
    box = sandbox(openFakeExpo);
    current.paused = pausingDatabase(box.path);
    const driver = await ExpoSqlDriver.open(current.paused.db);
    current.store = await SqliteTaskStore.open({ driver, clock: fixedClock });
    await current.store.mutate((tx) => tx.put(task({ title: 'before' })));
  });
  afterEach(() => {
    current.paused.close();
    box.dispose();
  });
  return current;
}

describe('ExpoSqlDriver with a paused read', () => {
  const current = usePausedStore();

  it('all when started after a saved change shows it, though an older read is running', async () => {
    const { store, paused } = current;
    const older = store.all();
    await paused.paused;
    await store.mutate((tx) => tx.put(task({ title: 'after' })));
    const newer = store.all();
    await new Promise((resolve) => setTimeout(resolve, 20));
    paused.release();

    const titles = [(await older)[0]?.title, (await newer)[0]?.title];

    expect(titles).toEqual(['before', 'after']);
  });

  it('a read inside a write when an older read is running does not deadlock', async () => {
    const { store, paused } = current;
    const older = store.all();
    await paused.paused;

    const inside = store.mutate(async (tx) => {
      const own = await tx.all();
      setTimeout(paused.release, 5);
      return [own.length, (await store.all()).length, await store.storeSeq()];
    });

    expect([await inside, (await older).length]).toEqual([[1, 1, 1], 1]);
  });
});
