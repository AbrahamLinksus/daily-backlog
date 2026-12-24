import { describe, expect, it, jest } from '@jest/globals';

import { StoreDataError } from '../../../src/domain/errors';
import { dayOf } from '../../../src/domain/dates';
import { DRIVERS, task, useSandbox } from './fixtures';

describe.each(DRIVERS)('TaskStore on %s', (_name, open) => {
  const box = useSandbox(open);

  it('put when reopened reads the same task back', async () => {
    const saved = task({ done: true, doneOn: dayOf(2026, 12, 24), snoozedUntil: 5 });
    await (await box().store()).mutate((tx) => tx.put(saved));

    const read = await (await box().store()).all();

    expect(read).toEqual([saved]);
  });

  it('put and remove when repeated on one id change that task', async () => {
    const store = await box().store();
    await store.mutate((tx) => tx.put(task()));
    await store.mutate((tx) => tx.put(task({ title: 'Renamed' })));
    const renamed = await store.mutate((tx) => tx.get(task().id));

    await store.mutate((tx) => tx.remove(task().id));

    expect([renamed?.title, await store.mutate((tx) => tx.all())]).toEqual(['Renamed', []]);
  });

  it('setSetting when reopened reads the value back, and the others give defaults', async () => {
    await (await box().store()).mutate((tx) => tx.setSetting('sync', { kind: 'ok', at: 7 }));
    const store = await box().store();

    const read = await store.mutate(async (tx) => [
      await tx.getSetting('sync'),
      await tx.getSetting('morning'),
      await tx.getSetting('selectedPackId'),
    ]);

    expect(read).toEqual([{ kind: 'ok', at: 7 }, '08:00', 'crew']);
  });
});

describe.each(DRIVERS)('TaskStore bad data on %s', (_name, open) => {
  const box = useSandbox(open);

  it('getSetting when the stored value is unreadable gives the default', async () => {
    const store = await box().store();
    const driver = await box().driver();
    await driver.write((tx) =>
      tx.run('INSERT INTO settings VALUES (?, ?), (?, ?)', ['morning', '"25:00"', 'sync', '{']),
    );

    const read = await store.mutate(async (tx) => [
      await tx.getSetting('morning'),
      await tx.getSetting('sync'),
    ]);

    expect(read).toEqual(['08:00', { kind: 'not_connected' }]);
  });

  it('all when a row is malformed throws StoreDataError', async () => {
    const store = await box().store();
    await store.mutate((tx) => tx.put(task()));
    await (await box().driver()).write((tx) => tx.run("UPDATE tasks SET day = 'soon'"));

    await expect(store.all()).rejects.toThrow(StoreDataError);
  });
});

describe.each(DRIVERS)('TaskStore transactions on %s', (_name, open) => {
  const box = useSandbox(open);

  it('mutate when it succeeds adds 1 to store_seq and notifies', async () => {
    const store = await box().store();
    const listener = jest.fn();
    const unsubscribe = store.subscribe(listener);
    await store.mutate((tx) => tx.put(task()));
    unsubscribe();
    await store.mutate((tx) => tx.remove(task().id));

    expect([await store.storeSeq(), listener.mock.calls.length]).toEqual([2, 1]);
  });

  it('mutate when the work throws saves nothing', async () => {
    const store = await box().store();
    const failing = store.mutate(async (tx) => {
      await tx.put(task());
      throw new Error('stop');
    });

    await expect(failing).rejects.toThrow('stop');
    expect([await store.all(), await store.storeSeq()]).toEqual([[], 0]);
  });
});

describe.each(DRIVERS)('TaskStore applied actions on %s', (_name, open) => {
  const box = useSandbox(open);

  it('markActionApplied when the same action comes twice changes the task once', async () => {
    const store = await box().store();
    await store.mutate((tx) => tx.put(task({ notes: '' })));
    const apply = () =>
      store.mutate(async (tx) => {
        const first = await tx.markActionApplied('00000000-action');
        const current = await tx.get(task().id);
        if (first && current) await tx.put({ ...current, notes: `${current.notes}x` });
        return first;
      });

    const results = [await apply(), await apply()];

    expect([results, (await store.all())[0]?.notes]).toEqual([[true, false], 'x']);
  });
});
