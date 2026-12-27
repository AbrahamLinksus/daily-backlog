/** A lease left by a process that was ended is waited out, not left to the next trigger. */
import { afterEach, describe, expect, it, jest } from '@jest/globals';

import { syncFixture } from './syncSetup';

const setup = syncFixture();

afterEach(() => {
  jest.useRealTimers();
});

const HELD_MS = 90_000;

async function held() {
  const s = await setup();
  await s.store.mutate((tx) => tx.sync.setMark('lease', s.clock.now().ms + HELD_MS));
  jest.useFakeTimers();
  const reads = () => s.notion.calls.filter((call) => call.startsWith('queryRange')).length;
  const pass = async (ms: number) => {
    s.later(ms);
    await jest.advanceTimersByTimeAsync(ms);
  };
  return { s, reads, pass };
}

describe('a sync that finds the lease held', () => {
  it('logs it and syncs once when the lease has run out', async () => {
    const { s, reads, pass } = await held();

    await s.sync.syncNow('open');
    await s.sync.syncNow('manual');
    await pass(HELD_MS - 1000);
    const early = reads();
    await pass(2000);
    jest.useRealTimers();
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(s.logger.lines.map((line) => line.event)).toContain('sync.lease_held');
    expect([early, reads()]).toEqual([0, 1]);
  });

  it('does not sync again once a later one got through', async () => {
    const { s, reads, pass } = await held();

    await s.sync.syncNow('open');
    await s.store.mutate((tx) => tx.sync.setMark('lease', null));
    await s.sync.syncNow('open');
    await pass(HELD_MS + 1000);

    expect(reads()).toBe(1);
  });
});
