import { afterEach, beforeEach, expect, it, jest } from '@jest/globals';

import type { SyncState } from '../../../src/domain/settings';
import { jobsOf } from '../../../src/ui/hooks/syncJobs';
import { FakeServices } from '../fakes/fakeServices';

/** A call that answers only when told to. */
function held<T>(value: T) {
  let release = () => {};
  const call = jest.fn(
    () =>
      new Promise<T>((resolve) => {
        release = () => resolve(value);
      }),
  );
  return { call, release: () => release() };
}

beforeEach(() => {
  jest.useFakeTimers();
});
afterEach(() => {
  jest.useRealTimers();
});

// Without a screen between: a button's own guard would hide these.
it('SyncJobs asked twice in one tick syncs once', async () => {
  const services = new FakeServices();
  const sync = held<SyncState>({ kind: 'ok', at: 0 });
  services.sync.syncNow = sync.call;
  const jobs = jobsOf(services.sync);

  const first = jobs.syncNow();
  const second = await jobs.syncNow();
  sync.release();

  expect(second).toBeNull();
  await expect(first).resolves.toEqual({ kind: 'ok', at: 0 });
  expect(sync.call).toHaveBeenCalledTimes(1);
});

it('SyncJobs answered twice in one tick passes on the first answer', async () => {
  const services = new FakeServices();
  const answer = held<'done'>('done');
  services.unsent = { waiting: 0, failed: 0, asked: 16 };
  services.sync.answerEmpty = answer.call;
  const jobs = jobsOf(services.sync);

  const first = jobs.answer(16, false);
  const second = await jobs.answer(16, true);
  await jest.advanceTimersByTimeAsync(0);
  services.unsent = { waiting: 0, failed: 0, asked: null };
  answer.release();
  await jest.advanceTimersByTimeAsync(500);

  expect(second).toBeNull();
  await expect(first).resolves.toBe(true);
  expect(answer.call.mock.calls).toEqual([[false, 16]]);
});

it('SyncJobs answered while a sync runs passes nothing on', async () => {
  const services = new FakeServices();
  services.sync.syncNow = held<SyncState>({ kind: 'ok', at: 0 }).call;
  const answer = jest.fn(services.sync.answerEmpty);
  services.sync.answerEmpty = answer;
  const jobs = jobsOf(services.sync);

  void jobs.syncNow();

  await expect(jobs.answer(16, true)).resolves.toBeNull();
  expect(answer).not.toHaveBeenCalled();
});
