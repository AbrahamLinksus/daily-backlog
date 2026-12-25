import { expect, it } from '@jest/globals';

import { action, type FakeNative } from '../fakes/fakeNative';
import { servicesFixture } from './setup';

const services = servicesFixture();

/** A new tap lands just before each of the first `count` publishes. */
function tapsBefore(native: FakeNative, count: number): void {
  let seq = 0;
  native.beforePublish = () => {
    if (seq >= count) return;
    seq += 1;
    native.pending.push(action({ id: `a${seq}`, seq }));
  };
}

const events = (lines: { event: string }[]) => lines.map((l) => l.event);

it('exactly 3 newer_actions: the third new drain is published', async () => {
  const s = await services();
  await s.seed();
  tapsBefore(s.native, 3);

  await s.publisher.publish();

  expect(s.native.published).toHaveLength(4);
  expect(s.native.published.at(-1)?.ackActionIds).toEqual(['a1', 'a2', 'a3']);
  expect(s.native.pending).toEqual([]);
  expect(events(s.logger.lines)).not.toContain('publish.gave_up');
});

it('4 newer_actions: gives up, keeps the actions, and the next trigger finishes', async () => {
  const s = await services();
  await s.seed();
  tapsBefore(s.native, 4);

  await s.publisher.publish();

  expect(s.native.published).toHaveLength(4);
  expect(events(s.logger.lines).filter((e) => e === 'publish.gave_up')).toHaveLength(1);
  expect(s.native.pending).toHaveLength(4);

  await s.publisher.publish();

  expect(s.native.published).toHaveLength(5);
  expect(s.native.pending).toEqual([]);
});

it('older_store stops at once', async () => {
  const s = await services();
  s.native.publish = async (p) => {
    s.native.published.push(p);
    return { result: 'older_store' };
  };

  await s.publisher.publish();

  expect(s.native.published).toHaveLength(1);
});

it.each(['readActions', 'publish'] as const)(
  'a %s that throws is not passed on, and the next publish works',
  async (call) => {
    const s = await services();
    await s.seed();
    s.native.pending = [action()];
    const real = s.native[call].bind(s.native);
    s.native[call] = async () => {
      throw Object.assign(new Error('native broke'), { code: 'ERR_BAD_PAYLOAD' });
    };

    await expect(s.publisher.publish()).resolves.toBeUndefined();

    expect(s.native.pending).toHaveLength(1);
    expect(s.logger.lines.at(-1)).toMatchObject({
      event: 'publish.failed',
      data: { code: 'ERR_BAD_PAYLOAD' },
    });
    Object.assign(s.native, { [call]: real });
    await s.publisher.publish();
    expect(s.native.pending).toEqual([]);
  },
);
