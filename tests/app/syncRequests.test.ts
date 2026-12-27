/** The sync asked for after a change: once, a moment after the last one (LLD §5.4). */
import { afterEach, beforeEach, expect, it, jest } from '@jest/globals';

import { ChangeSync, CHANGE_WAIT_MS } from '../../src/app/syncRequests';

beforeEach(() => {
  jest.useFakeTimers();
});
afterEach(() => {
  jest.useRealTimers();
});

function requester(syncing: () => Promise<unknown> = async () => undefined) {
  const reasons: string[] = [];
  const logged: [string, unknown][] = [];
  const changes = new ChangeSync(
    {
      syncNow: async (reason) => {
        reasons.push(reason);
        await syncing();
        return { kind: 'not_connected' };
      },
    },
    { log: (event, data) => void logged.push([event, data]) },
  );
  let settled = 0;
  const watch = () => void changes.settled().then(() => (settled += 1));
  return { changes, reasons, logged, watch, settled: () => settled };
}

it('makes one sync of ten ticks, one second after the last', async () => {
  const { changes, reasons } = requester();

  for (let tick = 0; tick < 10; tick += 1) {
    changes.afterChange();
    await jest.advanceTimersByTimeAsync(CHANGE_WAIT_MS - 1);
  }
  const during = reasons.length;
  await jest.advanceTimersByTimeAsync(1);

  expect(CHANGE_WAIT_MS).toBe(1000);
  expect(during).toBe(0);
  expect(reasons).toEqual(['change']);
});

it('syncs again for a change made after that', async () => {
  const { changes, reasons } = requester();

  changes.afterChange();
  await jest.advanceTimersByTimeAsync(CHANGE_WAIT_MS);
  changes.afterChange();
  await jest.advanceTimersByTimeAsync(CHANGE_WAIT_MS);

  expect(reasons).toEqual(['change', 'change']);
});

it('is settled at once with nothing asked, and else only after the sync', async () => {
  let finish: () => void = () => undefined;
  const app = requester(() => new Promise<void>((resolve) => (finish = resolve)));
  app.watch();
  await jest.advanceTimersByTimeAsync(0);
  const idle = app.settled();

  app.changes.afterChange();
  app.watch();
  await jest.advanceTimersByTimeAsync(CHANGE_WAIT_MS);
  const running = app.settled();
  // Asked while the sync runs: it waits for the same one.
  app.watch();
  await jest.advanceTimersByTimeAsync(0);
  const stillRunning = app.settled();
  finish();
  await jest.advanceTimersByTimeAsync(0);

  expect([idle, running, stillRunning, app.settled()]).toEqual([1, 1, 1, 3]);
});

it('logs only the code of a sync that fails, and settles', async () => {
  const failure = Object.assign(new Error('private words'), { code: 'ERR_FAKE' });
  const app = requester(() => Promise.reject(failure));

  app.changes.afterChange();
  app.watch();
  await jest.advanceTimersByTimeAsync(CHANGE_WAIT_MS);

  expect(app.logged).toEqual([['sync.failed', { code: 'ERR_FAKE' }]]);
  expect(app.settled()).toBe(1);
});
