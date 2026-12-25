import { expect, it } from '@jest/globals';

import { clockOf } from '../../src/domain/dates';
import { StoreBusyError } from '../../src/domain/errors';
import { ReminderSetup } from '../../src/services/reminders';
import { action, TASK_ID } from '../fakes/fakeNative';
import { FakeReminderSystem } from '../fakes/fakes';
import { servicesFixture } from './setup';

const services = servicesFixture();

async function app() {
  const s = await services();
  const system = new FakeReminderSystem();
  const { store, drain, publisher, clock } = s;
  const setup = new ReminderSetup({ system, store, drain, publisher, clock });
  /** Runs `call` and waits for the publish it started. */
  const published = async (call: () => Promise<unknown>) => {
    const answer = await call();
    await publisher.publishChecked();
    return { answer, sent: s.native.published.at(-2) };
  };
  return { ...s, system, setup, published };
}

it('status reports all four permissions and open leads to a page', async () => {
  const s = await app();

  await s.setup.open('battery');

  expect(await s.setup.status()).toEqual({
    notifications: true,
    channelOn: true,
    exactAlarms: true,
    batteryUnrestricted: false,
  });
  expect(s.system.opened).toEqual(['battery']);
});

it('sendTest sets the test reminder 10 seconds ahead, also with reminders off', async () => {
  const s = await app();
  await s.store.mutate((tx) => tx.setSetting('remindersOn', false));

  await s.setup.sendTest();

  expect(s.system.tests).toMatchObject([{ kind: 'test', when: { epochMs: 11_000 } }]);
});

it('sendTest that cannot be set rejects', async () => {
  const s = await app();
  s.system.scheduleTest = () => Promise.reject(new Error('refused'));

  await expect(s.setup.sendTest()).rejects.toThrow('refused');
});

it.each(['morning', 'evening'] as const)(
  'setTime of the %s saves and publishes with quietPast',
  async (which) => {
    const s = await app();

    const { answer, sent } = await s.published(() => s.setup.setTime(which, clockOf(7, 30)));

    expect(answer).toEqual({ task: null, message: 'Saved' });
    expect(await s.store.setting(which)).toBe('07:30');
    expect(sent?.quietPast).toBe(true);
    expect(sent?.alarms).toContainEqual(
      expect.objectContaining({ id: `${which}:2026-12-24`, when: { wall: '2026-12-24T07:30' } }),
    );
  },
);

it('setRemindersOn is quiet about the past only when switching on', async () => {
  const s = await app();

  const off = await s.published(() => s.setup.setRemindersOn(false));
  const on = await s.published(() => s.setup.setRemindersOn(true));

  expect([off.sent?.quietPast, off.sent?.alarms.length]).toEqual([false, 0]);
  expect(on.sent?.quietPast).toBe(true);
  expect(on.sent?.alarms.length).toBeGreaterThan(0);
});

it('setCharacterSoundsOn saves and publishes the switch', async () => {
  const s = await app();

  const { sent } = await s.published(() => s.setup.setCharacterSoundsOn(false));

  expect([sent?.sounds.on, sent?.quietPast]).toEqual([false, false]);
});

it('setHideNamesOnWidget saves and publishes a snapshot with no task name at once', async () => {
  const s = await app();
  await s.seed();
  const [seeded] = await s.store.all();

  const { answer, sent } = await s.published(() => s.setup.setHideNamesOnWidget(true));

  expect(answer).toEqual({ task: null, message: 'Saved' });
  expect(await s.store.setting('hideNamesOnWidget')).toBe(true);
  expect([sent?.snapshot.hideNames, sent?.quietPast]).toEqual([true, false]);
  expect(sent?.snapshot.days.flatMap((d) => d.rows)).toMatchObject([
    { taskId: TASK_ID, title: '' },
  ]);
  expect(JSON.stringify(sent?.snapshot)).not.toContain(seeded?.title);
});

it('setHideNamesOnWidget that cannot be saved changes and publishes nothing', async () => {
  const s = await app();
  s.store.mutate = () => Promise.reject(new StoreBusyError());

  const answer = await s.setup.setHideNamesOnWidget(true);

  expect(answer).toEqual({ task: null, message: "That didn't save. Try again." });
  expect(await s.store.setting('hideNamesOnWidget')).toBe(false);
  expect(s.native.published).toEqual([]);
});

it('a setting that cannot be saved because the store is busy says so', async () => {
  const s = await app();
  s.store.mutate = () => Promise.reject(new StoreBusyError());

  expect(await s.setup.setRemindersOn(false)).toEqual({
    task: null,
    message: "That didn't save. Try again.",
  });
  expect(s.native.published).toEqual([]);
});

it('a publish asked to be quiet during another’s reading is not sent loud', async () => {
  const s = await app();
  const load = s.shelf.reader.tryLoad.bind(s.shelf.reader);
  let asked: Promise<void> | null = null;
  s.shelf.reader.tryLoad = async () => {
    asked ??= s.publisher.publish({ quietPast: true });
    await load();
  };

  await s.publisher.publish();
  await asked;

  expect(s.native.published[0]?.quietPast).toBe(true);
});

it.each([
  ['open', false],
  ['done', true],
])('taskState of a task that is %s', async (state, done) => {
  const s = await app();
  await s.seed();
  if (done) await s.actions.setDone(TASK_ID, true);

  expect(await s.setup.taskState(TASK_ID)).toBe(state);
});

it('taskState counts a tap on Done made a moment before', async () => {
  const s = await app();
  await s.seed();
  s.native.pending = [action()];

  expect(await s.setup.taskState(TASK_ID)).toBe('done');
  expect(s.native.published).toEqual([]);
});

it('taskState of a task that is not there is gone, also when the taps cannot be read', async () => {
  const s = await app();
  s.native.readActions = () => Promise.reject(new Error('no bridge'));

  expect(await s.setup.taskState(TASK_ID)).toBe('gone');
});

it('taskState rejects when the store cannot be read', async () => {
  const s = await app();
  s.store.all = () => Promise.reject(new StoreBusyError());

  await expect(s.setup.taskState(TASK_ID)).rejects.toThrow(StoreBusyError);
});
