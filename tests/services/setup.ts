/** The services on the real store over Node's SQLite, with fakes for everything native. */
import { afterEach } from '@jest/globals';

import { ActionDrain } from '../../src/services/drain';
import { Publisher } from '../../src/services/publisher';
import { TaskActions } from '../../src/services/taskActions';
import { openFakeExpo, sandbox, task } from '../adapters/sqlite/fixtures';
import { FakeClock, FakeIds, FakeLogger, FakeSync } from '../fakes/fakes';
import { FakeNative, TASK_ID } from '../fakes/fakeNative';
import { packShelf } from '../fakes/fakePacks';
import { silenceRetries } from '../fakes/retries';

/** A builder of services. Calls in one test share the database file, as after a restart. */
export function servicesFixture() {
  let box: ReturnType<typeof sandbox> | null = null;
  const made: Publisher[] = [];
  afterEach(() => {
    made.splice(0).forEach(silenceRetries);
    box?.dispose();
    box = null;
  });
  return async (native = new FakeNative()) => {
    box ??= sandbox(openFakeExpo);
    const store = await box.store();
    const logger = new FakeLogger();
    const shelf = packShelf(logger);
    const clock = new FakeClock();
    const drain = new ActionDrain({ store, bridge: native, logger, clock });
    const publisher = new Publisher({
      store,
      drain,
      bridge: native,
      clock,
      logger,
      packs: shelf.reader,
      connected: () => true,
    });
    made.push(publisher);
    const sync = new FakeSync();
    const ids = new FakeIds();
    const actions = new TaskActions({ store, drain, publisher, sync, clock, ids });
    const seed = () => store.mutate((tx) => tx.put(task({ id: TASK_ID })));
    const saved = () => store.mutate((tx) => tx.get(TASK_ID));
    const queued = () => store.mutate((tx) => tx.outbox.all());
    const file = box;
    /** A second connection to the same database file. */
    const connect = () => file.driver();
    return {
      ...{ connect, store, native, logger, shelf, clock, drain, publisher, sync, actions },
      ...{ seed, saved, queued },
    };
  };
}
