/** The services on the real store over Node's SQLite, with fakes for everything native. */
import { afterEach } from '@jest/globals';

import { ActionDrain } from '../../src/services/drain';
import { Publisher } from '../../src/services/publisher';
import { openFakeExpo, sandbox, task } from '../adapters/sqlite/fixtures';
import { FakeClock, FakeLogger, FakeSoundFiles } from '../fakes/fakes';
import { FakeNative, TASK_ID } from '../fakes/fakeNative';

/** A builder of services. Calls in one test share the database file, as after a restart. */
export function servicesFixture() {
  let box: ReturnType<typeof sandbox> | null = null;
  afterEach(() => {
    box?.dispose();
    box = null;
  });
  return async (native = new FakeNative()) => {
    box ??= sandbox(openFakeExpo);
    const store = await box.store();
    const logger = new FakeLogger();
    const sounds = new FakeSoundFiles();
    const clock = new FakeClock();
    const drain = new ActionDrain({ store, bridge: native, logger });
    const publisher = new Publisher({
      store,
      drain,
      bridge: native,
      clock,
      logger,
      sounds,
      connected: () => true,
    });
    const seed = () => store.mutate((tx) => tx.put(task({ id: TASK_ID })));
    const saved = () => store.mutate((tx) => tx.get(TASK_ID));
    return { store, native, logger, sounds, clock, drain, publisher, seed, saved };
  };
}
