/**
 * The process dies between any two steps of read, apply, mark, acknowledge and publish; a new one
 * then runs. Each recorded action must have changed its task exactly once.
 */
import { afterEach, expect, it } from '@jest/globals';

import { SqliteTaskStore } from '../../src/adapters/sqlite/sqliteTaskStore';
import { dayOf } from '../../src/domain/dates';
import type { SqlDriver, SqlTx } from '../../src/ports/sql';
import type { TaskStore } from '../../src/ports/store';
import { ActionDrain } from '../../src/services/drain';
import { Publisher } from '../../src/services/publisher';
import { fixedClock, openFakeExpo, sandbox, task } from '../adapters/sqlite/fixtures';
import { action, FakeNative } from '../fakes/fakeNative';
import { silenceRetries } from '../fakes/retries';
import { packShelf } from '../fakes/fakePacks';
import { FakeClock, FakeLogger } from '../fakes/fakes';

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const DEAD = 'the process died';

/** Every step of every write transaction, counted; the process dies at step `at`. */
class Dying implements SqlDriver {
  steps = 0;
  at = 0;
  dead = false;

  constructor(private readonly inner: SqlDriver) {}

  private step(): void {
    this.steps += 1;
    if (this.steps === this.at) this.dead = true;
    if (this.dead) throw new Error(DEAD);
  }

  read<T>(sql: string, args?: (string | number | null)[]): Promise<T[]> {
    if (this.dead) return Promise.reject(new Error(DEAD));
    return this.inner.read<T>(sql, args);
  }

  async write<T>(work: (tx: SqlTx) => Promise<T>): Promise<T> {
    this.step(); // before the transaction
    const result = await this.inner.write(async (tx) => {
      const value = await work({
        read: async (sql, args) => {
          this.step();
          return tx.read(sql, args);
        },
        run: async (sql, args) => {
          this.step();
          return tx.run(sql, args);
        },
      });
      this.step(); // before the commit
      return value;
    });
    this.step(); // after the commit
    return result;
  }
}

let box: ReturnType<typeof sandbox> | null = null;
const made: Publisher[] = [];
const silence = () => made.splice(0).forEach(silenceRetries);
afterEach(() => {
  silence();
  box?.dispose();
  box = null;
});

const publisherOn = (store: TaskStore, bridge: FakeNative) => {
  const logger = new FakeLogger();
  const clock = new FakeClock();
  const drain = new ActionDrain({ store, bridge, logger, clock });
  const publisher = new Publisher({
    store,
    drain,
    bridge,
    clock,
    logger,
    packs: packShelf(new FakeLogger()).reader,
    connected: () => true,
  });
  made.push(publisher);
  return publisher;
};

const taps = () => [
  action({ id: 'a1', seq: 1, kind: 'snooze', taskId: uuid(1), at: 5000 }),
  action({ id: 'a2', seq: 2, kind: 'complete', taskId: uuid(2), at: 6000 }),
  action({ id: 'a3', seq: 3, kind: 'tomorrow', taskId: uuid(3), at: 7000 }),
  action({ id: 'a4', seq: 4, kind: 'complete', taskId: uuid(4), at: 8000 }),
  action({ id: 'a5', seq: 5, kind: 'reopen', taskId: uuid(4), at: 9000 }),
];

async function seeded() {
  silence();
  box?.dispose();
  box = sandbox(openFakeExpo);
  const store = await box.store();
  await store.mutate(async (tx) => {
    for (const n of [1, 2, 3, 4]) await tx.put(task({ id: uuid(n), day: dayOf(2026, 12, 24) }));
  });
  const native = new FakeNative();
  native.pending = taps();
  return { box, native };
}

const state = async (store: TaskStore) =>
  (await store.all()).sort((a, b) => a.id.localeCompare(b.id));

async function run(at: number) {
  const { box: files, native } = await seeded();
  const driver = new Dying(await files.driver());
  const first = await SqliteTaskStore.open({ driver, clock: fixedClock });
  driver.steps = 0;
  driver.at = at;
  await publisherOn(first, native).publish();
  const steps = driver.steps;

  // A new process on the same files.
  const second = await files.store();
  await publisherOn(second, native).publish();
  return { steps, tasks: await state(second), pending: native.pending, native };
}

const EXPECTED = [
  { day: '2026-12-24', done: false, snoozedUntil: 3_605_000, changedAt: 5000 },
  { done: true, doneOn: '2026-12-24', changedAt: 6000 },
  { day: '2026-12-25', done: false, changedAt: 7000 },
  { done: false, doneOn: null, changedAt: 9000 },
];

it('a death at any step of any transaction leaves each action applied once', async () => {
  const clean = await run(0);
  expect(clean.tasks).toMatchObject(EXPECTED);
  // Five transactions of several steps each; all of them are tried.
  expect(clean.steps).toBeGreaterThanOrEqual(25);

  for (let at = 1; at <= clean.steps; at += 1) {
    const crashed = await run(at);

    expect({ at, tasks: crashed.tasks }).toEqual({ at, tasks: clean.tasks });
    expect({ at, pending: crashed.pending }).toEqual({ at, pending: [] });
  }
}, 60_000);

it.each(['after the read', 'before Kotlin saves the publish', 'after Kotlin saved, no answer'])(
  'a death %s, then a replay, applies nothing twice',
  async (moment) => {
    const { box: files, native } = await seeded();
    const store = await files.store();
    const dies = new FakeNative();
    dies.pending = native.pending;
    const readActions = dies.readActions.bind(dies);
    const publish = dies.publish.bind(dies);
    if (moment === 'after the read') {
      dies.readActions = async () => {
        await readActions();
        throw new Error(DEAD);
      };
    } else {
      dies.publish = async (p) => {
        if (moment.startsWith('after')) await publish(p);
        throw new Error(DEAD);
      };
    }
    await publisherOn(store, dies).publish();
    // A later edit must survive the replay of the move.
    if (moment !== 'after the read') {
      await store.mutate(async (tx) => tx.put(task({ id: uuid(3), day: dayOf(2027, 1, 20) })));
    }
    native.pending = dies.pending;

    await publisherOn(await files.store(), native).publish();

    const tasks = await state(store);
    expect(tasks[2]?.day).toBe(moment === 'after the read' ? '2026-12-25' : '2027-01-20');
    expect(tasks[1]).toMatchObject({ done: true, changedAt: 6000 });
    expect(native.pending).toEqual([]);
  },
);
