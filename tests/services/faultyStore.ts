/** The shipped services on the real store, over a driver that fails at a chosen step. */
import { afterEach } from '@jest/globals';

import { SqliteTaskStore } from '../../src/adapters/sqlite/sqliteTaskStore';
import type { SqlDriver, SqlTx } from '../../src/ports/sql';
import { ActionDrain } from '../../src/services/drain';
import { Publisher } from '../../src/services/publisher';
import { TaskActions } from '../../src/services/taskActions';
import { fixedClock, openFakeExpo, sandbox, task } from '../adapters/sqlite/fixtures';
import { FakeClock, FakeIds, FakeLogger, FakeSync } from '../fakes/fakes';
import { packShelf } from '../fakes/fakePacks';
import { FakeNative, TASK_ID } from '../fakes/fakeNative';
import { silenceRetries } from '../fakes/retries';

/** Fails the `failAt`th statement of the next transactions; one past the last is the commit. */
function faultyDriver(inner: SqlDriver) {
  const fault = { failAt: 0, count: 0, error: new Error(), hit: false };
  const step = () => {
    fault.count += 1;
    if (fault.count !== fault.failAt) return;
    fault.hit = true;
    throw fault.error;
  };
  const wrap = (tx: SqlTx): SqlTx => ({
    read: async (sql, args) => {
      step();
      return tx.read(sql, args);
    },
    run: async (sql, args) => {
      step();
      return tx.run(sql, args);
    },
  });
  const driver: SqlDriver = {
    read: (sql, args) => inner.read(sql, args),
    write: (work) =>
      inner.write(async (tx) => {
        const result = await work(wrap(tx));
        step();
        return result;
      }),
  };
  const arm = (failAt: number, error: Error = new Error()) => {
    Object.assign(fault, { failAt, error, count: 0, hit: false });
  };
  return { driver, fault, arm };
}

const made: Publisher[] = [];

function wire(store: SqliteTaskStore, native: FakeNative) {
  const logger = new FakeLogger();
  const clock = new FakeClock();
  const drain = new ActionDrain({ store, bridge: native, logger, clock });
  const packs = packShelf(logger).reader;
  const publisher = new Publisher({
    ...{ store, drain, bridge: native, clock, logger, packs },
    connected: () => true,
  });
  made.push(publisher);
  const sync = new FakeSync();
  const ids = new FakeIds();
  const actions = new TaskActions({ store, drain, publisher, sync, clock, ids });
  return { actions, sync, publisher };
}

/** A builder; each call starts a new database and drops the one before. */
export function faultyFixture() {
  let box: ReturnType<typeof sandbox> | null = null;
  const dispose = () => {
    made.splice(0).forEach(silenceRetries);
    box?.dispose();
    box = null;
  };
  afterEach(dispose);
  return async (native = new FakeNative()) => {
    dispose();
    box = sandbox(openFakeExpo);
    const inner = await box.driver();
    const { driver, fault, arm } = faultyDriver(inner);
    const store = await SqliteTaskStore.open({ driver, clock: fixedClock });
    await store.mutate((tx) => tx.put(task({ id: TASK_ID, notionPageId: 'page' })));
    // Read outside a transaction: `mutate` would itself move `store_seq`.
    const state = async () => ({
      tasks: await store.all(),
      outbox: await inner.read('SELECT * FROM outbox'),
      gaveUpOn: await store.setting('gaveUpOn'),
      seq: await store.storeSeq(),
    });
    return { ...wire(store, native), store, native, state, arm, fault };
  };
}
