import { expect, it, jest } from '@jest/globals';

import { action } from '../fakes/fakeNative';
import { soundPack } from '../fakes/fakePacks';
import { servicesFixture } from './setup';

const services = servicesFixture();

it('publish after a tick acknowledges it and drops the reminder of the task', async () => {
  const s = await services();
  await s.seed();
  s.native.pending = [action()];

  await s.publisher.publish();

  const [sent] = s.native.published;
  expect(sent).toMatchObject({ seenActionSeq: 1, quietPast: false, alarmStyle: 'alarmClock' });
  expect(sent?.alarms.filter((a) => a.taskId !== null)).toEqual([]);
  expect(Object.keys(sent?.sounds.byState ?? {})).toHaveLength(6);
  expect(s.native.pending).toEqual([]);
});

it('publish refused with newer_actions drains again and succeeds', async () => {
  const s = await services();
  await s.seed();
  let taps = 1;
  s.native.beforePublish = () => {
    if (taps-- > 0) s.native.pending.push(action());
  };

  await s.publisher.publish();

  expect(s.native.published).toHaveLength(2);
  expect(await s.saved()).toMatchObject({ done: true });
  expect(s.native.pending).toEqual([]);
});

it('publish refused every time drains again 3 times and stops', async () => {
  const s = await services();
  let seq = 0;
  s.native.beforePublish = () => {
    seq += 1;
    s.native.pending.push(action({ id: `a${seq}`, seq }));
  };

  await s.publisher.publish();

  expect(s.native.published).toHaveLength(4);
  expect(s.logger.lines.map((l) => l.event)).toContain('publish.gave_up');
});

it('publish of a payload Kotlin cannot read keeps the recorded action', async () => {
  const s = await services();
  await s.seed();
  s.native.pending = [action()];
  s.native.beforePublish = () => {
    throw Object.assign(new Error('refused'), { code: 'ERR_BAD_PAYLOAD' });
  };

  await s.publisher.publish();

  expect(s.native.pending).toHaveLength(1);
  expect(s.logger.lines.at(-1)).toMatchObject({
    event: 'publish.failed',
    data: { code: 'ERR_BAD_PAYLOAD' },
  });
  s.native.beforePublish = () => undefined;
  await s.publisher.publish({ quietPast: true });
  expect(s.native.pending).toEqual([]);
  expect(await s.saved()).toMatchObject({ done: true });
});

it('publish with a chosen pack gives each state its sound, and no other state one', async () => {
  const s = await services();
  s.shelf.add(soundPack('x', 'packs/x/sounds/y.wav', 'y', ['given_up']));
  await s.store.mutate((tx) => tx.setSetting('selectedPackId', 'x'));

  await s.publisher.publish();

  expect(s.native.published[0]?.sounds.byState).toEqual({
    given_up: { kind: 'file', path: 'packs/x/sounds/y.wav', hash: 'y' },
  });
});

it('publish with sound files that cannot be read still arms, with no file sound', async () => {
  const s = await services();
  await s.seed();
  s.shelf.add(soundPack('x', 'packs/x/sounds/y.wav'));
  await s.store.mutate((tx) => tx.setSetting('selectedPackId', 'x'));
  s.shelf.files.uri = () => {
    throw Object.assign(new Error('no access to a folder'), { code: 'EACCES' });
  };

  await s.publisher.publish();

  expect(s.native.published[0]?.alarms.filter((a) => a.kind === 'task')).toHaveLength(1);
  expect(s.native.published[0]?.sounds.byState).toEqual({});
  const line = { at: 1, event: 'sound.unreadable', data: { code: 'EACCES' } };
  expect(s.logger.lines).toEqual([line]);
  await s.publisher.publish();
  expect(s.logger.lines).toEqual([line, line]);
});

it('publish with pack rows that cannot be read still arms, with the default sound', async () => {
  const s = await services();
  await s.seed();
  await s.store.mutate((tx) => tx.setSetting('selectedPackId', 'x'));
  s.shelf.store.all = () => Promise.reject(Object.assign(new Error('busy'), { code: 'EBUSY' }));

  expect(await s.publisher.publishChecked()).toBe(true);

  expect(s.native.published[0]?.alarms.filter((a) => a.kind === 'task')).toHaveLength(1);
  expect(s.native.published[0]?.sounds.byState).toEqual({});
  expect(s.logger.lines).toEqual([{ at: 1, event: 'pack.load_failed', data: { code: 'EBUSY' } }]);
});

it('publish that hangs is logged as stuck and no second one starts beside it', async () => {
  const s = await services();
  let reads = 0;
  s.native.readActions = () => {
    reads += 1;
    return new Promise(() => undefined);
  };
  jest.useFakeTimers();

  void s.publisher.publish();
  void s.publisher.publish();
  await jest.advanceTimersByTimeAsync(120_000);
  jest.useRealTimers();

  expect(reads).toBe(1);
  expect(s.logger.lines.map((l) => l.event)).toEqual(['publish.stuck']);
});

it('publish refused with older_store is logged and not repeated', async () => {
  const s = await services();
  s.native.publish = async () => ({ result: 'older_store' as const });

  await s.publisher.publish();

  expect(s.logger.lines.map((l) => l.event)).toEqual(['publish.older_store']);
});

it('publish carries quietPast on until a publish is accepted', async () => {
  const s = await services();
  s.native.beforePublish = () => {
    throw new Error('refused');
  };
  await s.publisher.publish({ quietPast: true });
  s.native.beforePublish = () => undefined;

  await s.publisher.publish();
  await s.publisher.publish();

  expect(s.native.published.map((p) => p.quietPast)).toEqual([true, false]);
});

it('publish with names hidden hands the widget 8 days and no task name', async () => {
  const s = await services();
  await s.seed();
  await s.store.mutate((tx) => tx.setSetting('hideNamesOnWidget', true));

  await s.publisher.publish();

  const snapshot = s.native.published[0]?.snapshot;
  expect(snapshot?.days).toHaveLength(8);
  expect(JSON.stringify(snapshot)).not.toContain('Water the plants');
});
