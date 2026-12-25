/** Behind, the retry, and up to date again (D-62). */
import { afterEach, expect, it, jest } from '@jest/globals';

import { servicesFixture } from './setup';

const services = servicesFixture();

afterEach(() => {
  jest.useRealTimers();
});

/** A native side that answers as `answer` says, and fake timers. */
async function app() {
  const s = await services();
  await s.seed();
  const native = { answer: 'fail' as 'fail' | 'ok' | 'older_store' | 'hang', calls: 0 };
  let release: () => void = () => undefined;
  s.native.publish = async () => {
    native.calls += 1;
    if (native.answer === 'hang') await new Promise<void>((resolve) => (release = resolve));
    if (native.answer === 'fail') throw Object.assign(new Error('broke'), { code: 'E_X' });
    return { result: native.answer === 'older_store' ? 'older_store' : 'ok' };
  };
  const changes: boolean[] = [];
  s.publisher.subscribe(() => changes.push(s.publisher.upToDate()));
  jest.useFakeTimers({ doNotFake: ['nextTick', 'queueMicrotask', 'setImmediate'] });
  /** Lets the real store finish what a timer started. */
  const settle = async () => {
    for (let i = 0; i < 100; i += 1) await new Promise((resolve) => setImmediate(resolve));
  };
  const pass = async (ms: number) => {
    await jest.advanceTimersByTimeAsync(ms);
    await settle();
  };
  return { ...s, state: native, changes, pass, settle, release: () => release() };
}

it('a failed publish says behind and retries after 5 s, 15 s, then every 60 s', async () => {
  const s = await app();
  expect(s.publisher.upToDate()).toBe(true);

  await s.publisher.publish();

  expect(s.publisher.upToDate()).toBe(false);
  for (const [wait, calls] of [
    [5_000, 2],
    [15_000, 3],
    [60_000, 4],
    [60_000, 5],
  ] as const) {
    await s.pass(wait - 1);
    expect(s.state.calls).toBe(calls - 1);
    await s.pass(1);
    expect(s.state.calls).toBe(calls);
  }
  expect(s.logger.lines.map((l) => l.event)).toEqual(['publish.failed']);
  expect(await s.saved()).toBeDefined();
});

it.each(['ok', 'older_store'] as const)(
  'a retry answered %s is up to date, stops, and the delays start over',
  async (answer) => {
    const s = await app();
    await s.publisher.publish();
    s.state.answer = answer;

    await s.pass(5_000);
    await s.pass(120_000);

    expect([s.publisher.upToDate(), s.state.calls]).toEqual([true, 2]);
    expect(s.changes).toEqual([false, true]);
    s.state.answer = 'fail';
    await s.publisher.publish();
    await s.pass(5_000);
    expect(s.state.calls).toBe(4);
  },
);

it('an attempt started by a tap takes the place of the waiting retry', async () => {
  const s = await app();
  await s.publisher.publish();
  await s.pass(3_000);

  await s.publisher.publish();
  await s.pass(4_999);

  expect(s.state.calls).toBe(2);
  await s.pass(1);
  expect(s.state.calls).toBe(3);
});

it('no answer for 30 s says behind, starts nothing beside it, and a late ok counts', async () => {
  const s = await app();
  s.state.answer = 'hang';
  const published = s.publisher.publish();
  await s.settle();

  await s.pass(30_000);

  expect([s.publisher.upToDate(), s.state.calls]).toEqual([false, 1]);
  await s.pass(120_000);
  expect(s.state.calls).toBe(1);
  s.state.answer = 'ok';
  s.release();
  await published;
  expect(s.changes).toEqual([false, true]);
});

it('a listener that throws stops neither the others nor the publish', async () => {
  const s = await app();
  const told: boolean[] = [];
  s.publisher.subscribe(() => {
    throw new Error('screen broke');
  });
  const stop = s.publisher.subscribe(() => told.push(true));

  await s.publisher.publish();
  stop();
  s.state.answer = 'ok';

  expect(await s.publisher.publishChecked()).toBe(true);
  expect(told).toEqual([true]);
  expect(s.logger.lines.map((l) => l.event)).toContain('publish.listener_failed');
});

it('a retry still carries a wanted quietPast', async () => {
  const s = await app();
  const quiet: boolean[] = [];
  const publish = s.native.publish;
  s.native.publish = (p) => {
    quiet.push(p.quietPast);
    return publish(p);
  };
  await s.publisher.publish({ quietPast: true });
  s.state.answer = 'ok';

  await s.pass(5_000);

  expect(quiet).toEqual([true, true]);
});
