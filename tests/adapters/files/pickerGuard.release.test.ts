/** A picker whose answer can no longer come must not keep every other picker shut. */
import { afterEach, beforeEach, expect, it, jest } from '@jest/globals';

import { ANSWER_WAIT_MS, PickerGuard } from '../../../src/adapters/files/pickerGuard';

beforeEach(() => {
  jest.useFakeTimers();
});
afterEach(() => {
  jest.useRealTimers();
});

/** A pick that answers only when told to. */
function held() {
  let answer: (uri: string | null) => void = () => undefined;
  const launch = jest.fn(() => new Promise<string | null>((resolve) => (answer = resolve)));
  return { launch, answer: (uri: string | null) => answer(uri) };
}

const wait = (ms: number) => jest.advanceTimersByTimeAsync(ms);

/** As Android reports a picker covering the app, or a recreated activity coming back. */
function leaveAndReturn(guard: PickerGuard) {
  guard.appStateChanged('background');
  guard.appStateChanged('active');
}

const opens = async (guard: PickerGuard) => {
  const launch = jest.fn(async () => 'next');
  await guard.run(launch);
  return launch.mock.calls.length === 1;
};

it('frees itself a while after the app is in front with the pick unanswered', async () => {
  const guard = new PickerGuard();
  const first = held();
  const settled = jest.fn();
  void guard.run(first.launch).then(settled);

  leaveAndReturn(guard);
  await wait(ANSWER_WAIT_MS - 1);
  expect(await opens(guard)).toBe(false);
  await wait(1);

  expect(await opens(guard)).toBe(true);
  expect(settled).not.toHaveBeenCalled();
});

it('stays shut while the picker is in front of the app, however long', async () => {
  const guard = new PickerGuard();
  void guard.run(held().launch);

  guard.appStateChanged('background');
  await wait(60 * ANSWER_WAIT_MS);

  expect(await opens(guard)).toBe(false);
});

it('stays shut if the app leaves the front again before the wait is over', async () => {
  const guard = new PickerGuard();
  void guard.run(held().launch);

  leaveAndReturn(guard);
  await wait(ANSWER_WAIT_MS - 1);
  guard.appStateChanged('background');
  await wait(10 * ANSWER_WAIT_MS);

  expect(await opens(guard)).toBe(false);
});

it('hands a late answer to its own caller, and stays shut for the newer pick', async () => {
  const guard = new PickerGuard();
  const first = held();
  const second = held();
  const old = guard.run(first.launch);
  leaveAndReturn(guard);
  await wait(ANSWER_WAIT_MS);
  const newer = guard.run(second.launch);

  first.answer('old');

  await expect(old).resolves.toBe('old');
  expect(await opens(guard)).toBe(false);
  second.answer('new');
  await expect(newer).resolves.toBe('new');
  expect(await opens(guard)).toBe(true);
});

it('does not let the wait for an answered pick free the next one', async () => {
  const guard = new PickerGuard();
  const first = held();
  const old = guard.run(first.launch);
  leaveAndReturn(guard);
  first.answer('old');
  await old;
  void guard.run(held().launch);

  await wait(ANSWER_WAIT_MS);

  expect(await opens(guard)).toBe(false);
});
