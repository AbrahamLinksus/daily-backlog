import { describe, expect, it, jest } from '@jest/globals';

import { ExpoSqlDriver } from '../../../src/adapters/sqlite/expoSqlDriver';
import { clockOf } from '../../../src/domain/dates';
import { StoreBusyError } from '../../../src/domain/errors';
import { fakeExpoDatabase } from './fakeExpoDatabase';
import { DRIVERS, openFakeExpo, sandbox, task, useSandbox } from './fixtures';

describe.each(DRIVERS)('TaskStore.setting on %s', (_name, open) => {
  const box = useSandbox(open);

  it('setting when saved or missing gives the value or the default', async () => {
    const store = await box().store();
    await store.mutate((tx) => tx.setSetting('morning', clockOf(7, 15)));

    const read = [await store.setting('morning'), await store.setting('evening')];

    expect(read).toEqual(['07:15', '21:00']);
  });

  it('setting when read leaves store_seq and notifies nobody', async () => {
    const store = await box().store();
    const listener = jest.fn();
    store.subscribe(listener);

    await store.setting('sync');

    expect([await store.storeSeq(), listener.mock.calls.length]).toEqual([0, 0]);
  });
});

describe.each(DRIVERS)('TaskStore small cases on %s', (_name, open) => {
  const box = useSandbox(open);

  it('put when text holds a NUL character saves the rest of it', async () => {
    const store = await box().store();
    await store.mutate((tx) => tx.put(task({ title: 'a\u0000b', notes: '\u0000c' })));

    const [saved] = await store.all();

    expect([saved?.title, saved?.notes]).toEqual(['ab', 'c']);
  });

  it('subscribe when removed before the notification arrives is not called', async () => {
    const store = await box().store();
    const second = jest.fn();
    let unsubscribe = (): void => undefined;
    store.subscribe(() => unsubscribe());
    unsubscribe = store.subscribe(second);

    await store.mutate((tx) => tx.put(task()));

    expect(second).not.toHaveBeenCalled();
  });

  it('write when SQLite has already rolled back reports the first error', async () => {
    const driver = await box().driver();

    const failing = driver.write(async (tx) => {
      await tx.run('ROLLBACK');
      throw new Error('first');
    });

    await expect(failing).rejects.toThrow('first');
  });
});

describe('ExpoSqlDriver.open', () => {
  it('open when the database is locked throws StoreBusyError', async () => {
    const box = sandbox(openFakeExpo);
    const fake = fakeExpoDatabase(box.path);
    const locked = async () => Promise.reject(new Error('database is locked'));

    const opening = ExpoSqlDriver.open({ ...fake, execAsync: locked });

    await expect(opening).rejects.toThrow(StoreBusyError);
    fake.close();
    box.dispose();
  });
});
