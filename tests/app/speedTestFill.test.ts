/**
 * @jest-environment node
 */
import { describe, expect, it } from '@jest/globals';

import { fillEmptyStore } from '../../src/app/speedTest/fill';
import { isMadeUp, MADE_UP_COUNT, madeUpTasks } from '../../src/app/speedTest/madeUpTasks';
import { textLength, titleOf, NOTES_MAX, TITLE_MAX } from '../../src/domain/task';
import { DRIVERS, fixedClock, task, useSandbox } from '../adapters/sqlite/fixtures';

const made = () => madeUpTasks(fixedClock.now());
const today = fixedClock.now().day;
/** Enough where the number does not matter: the whole list is slow to write many times over. */
const few = () => made().slice(0, 20);

describe('madeUpTasks', () => {
  it('madeUpTasks from the fixed seed gives the same 5,000 tasks every time', () => {
    const tasks = made();

    expect(tasks).toHaveLength(MADE_UP_COUNT);
    expect(made()).toEqual(tasks);
    expect(new Set(tasks.map((t) => t.id)).size).toBe(MADE_UP_COUNT);
    expect(tasks.every((t) => isMadeUp(t.id) && t.notionPageId === null)).toBe(true);
  });

  it('madeUpTasks spreads days, times, done, notes, long titles and emoji', () => {
    const tasks = made();
    const count = (has: (t: (typeof tasks)[number]) => boolean) => tasks.filter(has).length;

    expect(count((t) => t.done)).toBeGreaterThan(2500);
    expect(count((t) => t.day === null)).toBeGreaterThan(800);
    expect(count((t) => !t.done && t.day === today)).toBeGreaterThan(3);
    expect(count((t) => !t.done && t.day !== null && t.day > today)).toBeGreaterThan(500);
    expect(count((t) => !t.done && t.day !== null && t.day < today)).toBeGreaterThan(100);
    expect(count((t) => t.time !== null)).toBeGreaterThan(1500);
    expect(count((t) => t.deadline !== null)).toBeGreaterThan(300);
    expect(count((t) => t.notes !== '')).toBeGreaterThan(900);
    expect(count((t) => textLength(t.notes) > 1000)).toBeGreaterThan(50);
    expect(count((t) => textLength(t.title) === TITLE_MAX)).toBeGreaterThan(100);
    expect(count((t) => /\p{Extended_Pictographic}/u.test(t.title))).toBeGreaterThan(300);
  });

  it('madeUpTasks keeps the rules of a task', () => {
    for (const t of made()) {
      expect(titleOf(t.title)).toBe(t.title);
      expect(textLength(t.notes)).toBeLessThanOrEqual(NOTES_MAX);
      expect(t.done).toBe(t.doneOn !== null);
      expect(t.day === null && t.time !== null).toBe(false);
      expect(t.doneOn === null || t.doneOn <= today).toBe(true);
    }
  });
});

describe.each(DRIVERS)('fillEmptyStore on %s', (_name, open) => {
  const box = useSandbox(open);

  it('fillEmptyStore on an empty store adds them all and queues nothing', async () => {
    const store = await box().store();

    expect(await fillEmptyStore(store, made)).toBe(MADE_UP_COUNT);

    expect(await store.all()).toHaveLength(MADE_UP_COUNT);
    expect(await store.mutate((tx) => tx.outbox.all())).toEqual([]);
  });

  it('fillEmptyStore when it fails halfway leaves the store empty and fills later', async () => {
    const store = await box().store();
    const broken = () => {
      const tasks = few();
      // A title that is not text is refused by the table halfway through.
      tasks[10] = { ...task(), title: null as unknown as string };
      return tasks;
    };

    await expect(fillEmptyStore(store, broken)).rejects.toThrow();
    const again = await box().store();

    expect(await again.all()).toEqual([]);
    expect(await fillEmptyStore(again, few)).toBe(20);
  });

  it('fillEmptyStore twice at once, and again after a restart, fills once', async () => {
    const store = await box().store();

    const counts = await Promise.all([fillEmptyStore(store, few), fillEmptyStore(store, few)]);
    const restarted = await box().store();

    expect(counts).toEqual([20, 0]);
    expect(await fillEmptyStore(restarted, few)).toBe(0);
    expect(await restarted.all()).toHaveLength(20);
  });
});

describe.each(DRIVERS)('fillEmptyStore on %s, which has been used', (_name, open) => {
  const box = useSandbox(open);

  it.each([
    ['an open task', task()],
    ['a done task', task({ done: true, doneOn: today })],
    ['an unsent task', task({ notionPageId: null, day: null, time: null })],
  ])('fillEmptyStore with %s adds nothing', async (_case, own) => {
    const store = await box().store();
    await store.mutate((tx) => tx.put(own));

    expect(await fillEmptyStore(store, few)).toBe(0);
    expect(await store.all()).toHaveLength(1);
  });
});

describe.each(DRIVERS)('fillEmptyStore on %s, asked too early', (_name, open) => {
  const box = useSandbox(open);

  it.each(['a task', 'only a deletion still to be sent'])(
    'fillEmptyStore looks inside the transaction and finds %s',
    async (kind) => {
      const store = await box().store();
      await store.mutate(async (tx) => {
        const own = task({ notionPageId: '00000000-0000-4000-8000-0000000000aa' });
        await tx.put(own);
        if (kind === 'a task') return;
        await tx.enqueue(own.id, 'trash', 2);
        await tx.remove(own.id);
      });
      // As if another start had not yet counted the change when this one asked.
      const unchanged = {
        ...{ all: () => store.all(), setting: store.setting.bind(store) },
        subscribe: store.subscribe.bind(store),
        mutate: store.mutate.bind(store),
        storeSeq: async () => 0,
        view: store.view.bind(store),
      };

      expect(await fillEmptyStore(unchanged, few)).toBe(0);
    },
  );

  it('fillEmptyStore on a store whose tasks are all gone again adds nothing', async () => {
    const store = await box().store();
    await store.mutate((tx) => tx.put(task()));
    await store.mutate((tx) => tx.remove(task().id));

    expect(await fillEmptyStore(store, few)).toBe(0);
    expect(await store.all()).toEqual([]);
  });
});
