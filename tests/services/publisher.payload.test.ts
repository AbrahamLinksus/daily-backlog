/** What a saved task becomes in the payload, around now and around midnight. */
import { expect, it } from '@jest/globals';

import { clockOf, dayOf } from '../../src/domain/dates';
import { task } from '../adapters/sqlite/fixtures';
import { TASK_ID } from '../fakes/fakeNative';
import { servicesFixture } from './setup';

const services = servicesFixture();

/** Publishes one saved task with the clock at 24 December, 2:10 PM. */
async function sentFor(changes: Parameters<typeof task>[0]) {
  const s = await services();
  await s.store.mutate((tx) => tx.put(task(changes)));
  await s.publisher.publish();
  const sent = s.native.published[0];
  return {
    alarms: sent?.alarms.filter((a) => a.taskId === TASK_ID) ?? [],
    today: sent?.snapshot.days[0],
    tomorrow: sent?.snapshot.days[1],
  };
}

it('publish of a task due in 2 minutes hands over its alarm and a row for today', async () => {
  const { alarms, today } = await sentFor({ day: dayOf(2026, 12, 24), time: clockOf(14, 12) });

  expect(alarms).toEqual([
    expect.objectContaining({
      title: 'Water the plants',
      when: { wall: '2026-12-24T14:12' },
    }),
  ]);
  expect(today?.day).toBe('2026-12-24');
  expect(today?.rows).toContainEqual(
    expect.objectContaining({ taskId: TASK_ID, title: 'Water the plants', meta: '2:12 PM' }),
  );
});

it('publish of a task just after midnight puts its row on tomorrow only', async () => {
  const { alarms, today, tomorrow } = await sentFor({
    day: dayOf(2026, 12, 25),
    time: clockOf(0, 1),
  });

  expect(alarms.map((a) => a.when)).toEqual([{ wall: '2026-12-25T00:01' }]);
  expect(today?.rows.map((r) => r.taskId)).not.toContain(TASK_ID);
  expect(tomorrow?.rows.map((r) => r.taskId)).toContain(TASK_ID);
});

it('publish when the chosen pack is gone still arms, with no sound per state', async () => {
  const s = await services();
  await s.seed();
  await s.store.mutate((tx) => tx.setSetting('selectedPackId', 'x'));
  expect(await s.publisher.publishChecked()).toBe(true);

  const [sent] = s.native.published;
  expect(sent?.alarms.filter((a) => a.taskId === TASK_ID)).toHaveLength(1);
  // A state left out of `byState` plays the phone's default sound.
  expect(sent?.sounds).toEqual({ on: true, packId: 'x', byState: {} });
  expect(s.logger.lines).toEqual([]);
});

it('publish names the chosen pack’s still picture and Mirror for each state', async () => {
  const s = await services();
  const picture = { width: 4, height: 4, animated: false, mirror: true };
  const file = 'packs/x/a.webp';
  const started = { ...picture, file, stillFile: file };
  s.shelf.add({ id: 'x', name: 'x', origin: 'made', pictures: { started }, sounds: {} });
  await s.store.mutate((tx) => tx.setSetting('selectedPackId', 'x'));

  await s.publisher.publish();

  const art = s.native.published[0]?.snapshot.art;
  expect(art?.started).toEqual({ file, crew: 'started', mirror: true });
  expect(art?.all_done).toEqual({ file: null, crew: 'all_done', mirror: false });
});
