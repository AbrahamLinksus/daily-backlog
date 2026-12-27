/** SPEC §5's examples for F-4, F-5 and F-10, and US-10, with their own numbers and words. */
import { expect, it } from '@jest/globals';

import { characterView } from '../../src/domain/character';
import { clockOf, dayOf, epochOf, type Day } from '../../src/domain/dates';
import type { PublishPayload } from '../../src/ports/native';
import type { StoredTask } from '../../src/ports/store';
import { task } from '../adapters/sqlite/fixtures';
import { action, TASK_ID } from '../fakes/fakeNative';
import { soundPack } from '../fakes/fakePacks';
import { servicesFixture } from './setup';
import { syncFixture } from './sync/syncSetup';

const services = servicesFixture();
const synced = syncFixture();

const THURSDAY = dayOf(2026, 12, 24);
const HALF_FIVE = clockOf(17, 30);
const AT_HALF_FIVE = epochOf(THURSDAY, HALF_FIVE);
const LABELS = {
  done: 'Crowned it',
  snooze: 'Numb it for 1h',
  tomorrow: 'Brace for tomorrow',
  pick: 'Fill a slot',
};
const DENTIST = { title: 'Book dentist appointment', day: THURSDAY, time: HALF_FIVE };

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

/** Five tasks of `day`, the dentist first; `done` of the others are finished. */
const five = (day: Day, done: number) =>
  [1, 2, 3, 4, 5].map((n) =>
    task({
      id: uuid(n),
      title: n === 1 ? DENTIST.title : `Task ${n}`,
      day,
      time: null,
      done: n > 1 && n <= done + 1,
    }),
  );

/** What the phone draws from a publish: how far today is, and the face for that. */
function faceSent(sent: PublishPayload | undefined) {
  const today = sent?.snapshot.days[0];
  const done = today?.rows.filter((r) => r.done).length ?? 0;
  return { done, total: today?.total, ...today?.faces[done] };
}

async function withTasks(...tasks: StoredTask[]) {
  const s = await services();
  await s.store.mutate(async (tx) => {
    for (const one of tasks) await tx.put(one);
  });
  const all = () => s.store.mutate((tx) => tx.all());
  return { ...s, all };
}

it('F-4: "Numb it for 1h" at Thu 5:30 PM reminds at 6:30 PM and keeps 5:30 PM', async () => {
  const s = await withTasks(task({ ...DENTIST, labels: LABELS }));
  s.clock.value = { ms: AT_HALF_FIVE, day: THURSDAY, time: HALF_FIVE };
  await s.publisher.publish();
  expect(s.native.published[0]?.alarms.find((a) => a.kind === 'task')?.buttons?.snooze).toBe(
    'Numb it for 1h',
  );

  s.native.pending = [action({ kind: 'snooze', at: AT_HALF_FIVE, from: 'notification' })];
  await s.publisher.publish();

  const sent = s.native.published.at(-1);
  expect(sent?.alarms.filter((a) => a.kind === 'snooze').map((a) => a.when)).toEqual([
    { epochMs: epochOf(THURSDAY, clockOf(18, 30)) },
  ]);
  expect(await s.saved()).toMatchObject({ day: THURSDAY, time: '17:30' });
  expect(sent?.snapshot.days[0]?.rows[0]).toMatchObject({ meta: '5:30 PM', done: false });
});

it('F-4: "Brace for tomorrow" gives Friday 5:30 PM in the app and in Notion', async () => {
  const s = await synced();
  const dentist = await s.pulled({
    title: DENTIST.title,
    day: '2026-12-24T17:30:00+01:00',
    source: 'Chat',
    doneLabel: LABELS.done,
    snoozeLabel: LABELS.snooze,
    tomorrowLabel: LABELS.tomorrow,
    pickLabel: LABELS.pick,
  });
  expect(dentist).toMatchObject({ day: THURSDAY, time: '17:30', labels: LABELS });
  s.later(AT_HALF_FIVE - s.clock.value.ms);
  s.native.pending = [
    action({ kind: 'tomorrow', taskId: dentist.id, at: AT_HALF_FIVE, from: 'notification' }),
  ];

  await s.publisher.publish();
  await s.sync.syncNow('change');

  expect(await s.get(dentist.id)).toMatchObject({ day: '2026-12-25', time: '17:30' });
  expect(s.rowOf(dentist.notionPageId).task.fields.day).toBe('2026-12-25T17:30:00+01:00');
});

/**
 * The phone picks the sound as the reminder fires (Kotlin). This is the app's half: what it has
 * been told by then.
 */
it('F-4: after 4 of 5, the phone holds the "Nearly there" face and sound, not "Nothing done"', async () => {
  const [, ...others] = five(THURSDAY, 0);
  const s = await withTasks(task({ ...DENTIST, id: TASK_ID }), ...others);
  const armed = `task:${TASK_ID}:2026-12-24T17:30`;
  const none = soundPack('x', 'packs/x/sounds/none.wav', 'none', ['nothing_done']);
  const nearly = soundPack('x', 'packs/x/sounds/nearly.wav', 'nearly', ['nearly_there']);
  s.shelf.add({ ...none, sounds: { ...none.sounds, ...nearly.sounds } });
  await s.store.mutate((tx) => tx.setSetting('selectedPackId', 'x'));
  s.clock.value = { ...s.clock.value, time: clockOf(8, 0) };
  await s.publisher.publish();
  expect(s.native.published[0]?.alarms.map((a) => a.id)).toContain(armed);

  for (const n of [2, 3, 4, 5]) await s.actions.setDone(uuid(n), true);
  await s.publisher.publish();

  const sent = s.native.published.at(-1);
  expect(faceSent(sent)).toMatchObject({ done: 4, total: 5, state: 'nearly_there' });
  expect(sent?.sounds.byState).toEqual({
    nothing_done: { kind: 'file', path: 'packs/x/sounds/none.wav', hash: 'none' },
    nearly_there: { kind: 'file', path: 'packs/x/sounds/nearly.wav', hash: 'nearly' },
  });
  expect(sent?.alarms.map((a) => a.id)).toContain(armed);
});

it('F-5: 2 tasks open on Thursday are announced at 9:00 PM', async () => {
  const s = await withTasks(...five(THURSDAY, 3));

  await s.publisher.publish();

  const alarms = s.native.published[0]?.alarms;
  expect(alarms?.find((a) => a.id === 'evening:2026-12-24')).toMatchObject({
    when: { wall: '2026-12-24T21:00' },
    title: '2 tasks left',
    text: 'Decide where they go and plan Friday',
  });
});

it('F-10: a widget tick on "Book dentist appointment" at 3 of 5 gives 4 of 5, nearly there', async () => {
  const s = await withTasks(...five(THURSDAY, 3));
  s.native.pending = [action({ taskId: TASK_ID, from: 'widget' })];

  await s.publisher.publish();

  expect(faceSent(s.native.published.at(-1))).toMatchObject({
    done: 4,
    total: 5,
    state: 'nearly_there',
    line: "One to go. Don't stop now.",
  });
  expect(characterView(await s.all(), false, s.clock.now())).toMatchObject({
    state: 'nearly_there',
    done: 4,
    total: 5,
  });
});

it('US-10: the morning summary rings at 8:00 AM with the count and the first task', async () => {
  const s = await withTasks(...five(dayOf(2026, 12, 25), 0));

  await s.publisher.publish();

  const alarms = s.native.published[0]?.alarms;
  expect(alarms?.find((a) => a.id === 'morning:2026-12-25')).toMatchObject({
    when: { wall: '2026-12-25T08:00' },
    title: '5 tasks today',
    text: 'First: Book dentist appointment',
  });
});
