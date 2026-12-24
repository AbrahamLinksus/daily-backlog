import { describe, expect, it, jest } from '@jest/globals';

import type { TaskTx } from '../../../src/ports/store';
import { DRIVERS, task, useSandbox } from './fixtures';

const OTHER = '00000000-0000-4000-8000-000000000002';
const PAGE = '00000000-0000-4000-8000-0000000000aa';

/** One of every kind of change. */
async function changeEverything(tx: TaskTx): Promise<void> {
  await tx.put(task({ title: 'Changed' }));
  await tx.put(task({ id: OTHER }));
  await tx.setSetting('remindersOn', false);
  await tx.markActionApplied('00000000-action');
}

async function seeded(box: ReturnType<typeof useSandbox>) {
  const store = await box().store();
  await store.mutate((tx) => tx.put(task()));
  return store;
}

describe.each(DRIVERS)('TaskStore rollback on %s', (_name, open) => {
  const box = useSandbox(open);

  it('mutate when it throws after several changes keeps the old state', async () => {
    const store = await seeded(box);
    const listener = jest.fn();
    store.subscribe(listener);

    const failing = store.mutate(async (tx) => {
      await changeEverything(tx);
      await tx.remove(task().id);
      throw new Error('halfway');
    });

    await expect(failing).rejects.toThrow('halfway');
    expect([await store.all(), await store.storeSeq()]).toEqual([[task()], 1]);
    expect(listener).not.toHaveBeenCalled();
  });

  it('mutate after a rolled back one can apply the same action and setting', async () => {
    const store = await seeded(box);
    await store
      .mutate(async (tx) => {
        await changeEverything(tx);
        throw new Error('halfway');
      })
      .catch(() => undefined);

    const after = await store.mutate(async (tx) => [
      await tx.getSetting('remindersOn'),
      await tx.markActionApplied('00000000-action'),
    ]);

    expect([after, await store.storeSeq()]).toEqual([[true, true], 2]);
  });
});

describe.each(DRIVERS)('TaskStore refused statement on %s', (_name, open) => {
  const box = useSandbox(open);

  it('mutate when SQLite refuses a later statement saves none of the earlier ones', async () => {
    const store = await box().store();
    await store.mutate((tx) => tx.put(task({ notionPageId: PAGE })));

    const failing = store.mutate(async (tx) => {
      await tx.put(task({ notionPageId: PAGE, title: 'Changed' }));
      await tx.put(task({ id: OTHER, notionPageId: PAGE }));
    });

    await expect(failing).rejects.toThrow(/UNIQUE/);
    expect((await store.all()).map((t) => t.title)).toEqual([task().title]);
    expect(await store.storeSeq()).toBe(1);
  });
});
