import { expect, it, jest } from '@jest/globals';

import { action } from '../fakes/fakeNative';
import { servicesFixture } from './setup';

const services = servicesFixture();

/** A native side that answers each publish only when the test says so. */
const held = async () => {
  const s = await services();
  const waiting: ((result: 'ok' | 'older_store') => void)[] = [];
  const running = { now: 0, most: 0, started: 0 };
  s.native.publish = async () => {
    running.started += 1;
    running.now += 1;
    running.most = Math.max(running.most, running.now);
    const result = await new Promise<'ok' | 'older_store'>((resolve) => waiting.push(resolve));
    running.now -= 1;
    return { result };
  };
  const answer = async (result: 'ok' | 'older_store') => {
    while (!waiting.length) await new Promise((resolve) => setImmediate(resolve));
    waiting.shift()?.(result);
  };
  return { ...s, answer, running };
};

it('publishChecked behind a running publish gets the answer of its own attempt', async () => {
  const s = await held();
  const earlier = s.publisher.publishChecked();
  const later = s.publisher.publishChecked();

  await s.answer('ok');
  await s.answer('older_store');

  expect(await Promise.all([earlier, later])).toEqual([true, false]);
  expect(s.running).toMatchObject({ most: 1, started: 2 });
});

it('publishChecked among plain publishes never overlaps them', async () => {
  const s = await held();
  const calls = [s.publisher.publish(), s.publisher.publishChecked(), s.publisher.publish()];

  await s.answer('older_store');
  await s.answer('ok');
  await s.answer('older_store');

  expect(await Promise.all(calls)).toEqual([undefined, true, undefined]);
  expect(s.running).toMatchObject({ most: 1, started: 3 });
});

it('publishChecked behind a publish that never answers logs it and starts no second one', async () => {
  const s = await held();
  jest.useFakeTimers({ doNotFake: ['nextTick', 'queueMicrotask', 'setImmediate'] });
  let answered = false;
  void s.publisher.publishChecked();
  void s.publisher.publishChecked().then(() => (answered = true));

  while (s.running.started === 0) await new Promise((resolve) => setImmediate(resolve));
  await jest.advanceTimersByTimeAsync(31_000);

  expect(s.logger.lines.map((l) => l.event)).toContain('publish.stuck');
  expect(s.running.started).toBe(1);
  expect(answered).toBe(false);
  jest.useRealTimers();
});

it('publishChecked after an attempt that threw still runs', async () => {
  const s = await services();
  let broken = true;
  s.native.beforePublish = () => {
    if (broken) throw new Error('native broke');
  };
  const first = await s.publisher.publishChecked();
  broken = false;

  expect([first, await s.publisher.publishChecked()]).toEqual([false, true]);
});

it.each([
  ['is refused', async () => ({ result: 'older_store' as const })],
  [
    'throws',
    async (): Promise<never> => {
      throw new Error('native broke');
    },
  ],
])('publishChecked when the publish %s is false and the change stays', async (_, publish) => {
  const s = await services();
  await s.seed();
  s.native.publish = publish;

  expect(await s.publisher.publishChecked()).toBe(false);
  expect(await s.saved()).toBeDefined();
});

it('publishChecked refused with newer_actions and then accepted is true', async () => {
  const s = await services();
  let taps = 1;
  s.native.beforePublish = () => {
    if (taps-- > 0) s.native.pending.push(action());
  };

  expect(await s.publisher.publishChecked()).toBe(true);
  expect(s.native.published).toHaveLength(2);
});
