import { expect, it } from '@jest/globals';

import { clockOf, dayOf } from '../../src/domain/dates';
import { notAcceptedText } from '../../src/domain/text';
import { PROOF_PACK_ID, ProofSetup } from '../../src/services/proofSetup';
import { ReminderSetup } from '../../src/services/reminders';
import { action } from '../fakes/fakeNative';
import { FakeSoundTools } from '../fakes/fakes';
import { servicesFixture } from './setup';

const ID = '00000000-0000-4000-8000-000000000009';

const services = servicesFixture();
const proofWith = async () => {
  const s = await services();
  const soundTools = new FakeSoundTools();
  const proof = new ProofSetup({
    store: s.store,
    publisher: s.publisher,
    clock: s.clock,
    ids: { newId: () => ID },
    logger: s.logger,
    soundTools,
    soundFiles: s.sounds,
  });
  return { ...s, soundTools, proof };
};

it('setReminder publishes a task alarm that many minutes ahead', async () => {
  const s = await proofWith();

  await s.proof.setReminder(7);

  const [alarm] = (s.native.published[0]?.alarms ?? []).filter((a) => a.kind === 'task');
  expect(alarm).toMatchObject({ taskId: ID, when: { wall: '2026-12-24T14:18' } });
});

it('chooseSound with a saved file selects it and removes the old one', async () => {
  const s = await proofWith();
  const file = `packs/${PROOF_PACK_ID}/sounds/h.wav`;
  s.sounds.picked = 'content://picked';
  s.soundTools.answer = { file, hash: 'h', type: 'wav', bytes: 1, durationMs: 1 };

  expect(await s.proof.chooseSound()).toBeNull();

  expect(await s.proof.sound()).toBe('file');
  expect(s.sounds.kept).toEqual([file]);
  await s.proof.useCrewTone();
  expect(await s.proof.sound()).toBe('crew');
});

it('chooseSound with a refused file says why and keeps the old sound', async () => {
  const s = await proofWith();
  s.sounds.picked = 'content://picked';

  expect(await s.proof.chooseSound()).toBe(
    'That sound is too long. Choose one of 10 seconds or less.',
  );
  expect(await s.proof.sound()).toBe('crew');
  s.sounds.picked = null;
  expect(await s.proof.chooseSound()).toBeNull();
});

it('actions lists the recorded taps only', async () => {
  const s = await proofWith();
  const seen: number[] = [];
  const stop = s.proof.subscribe(() => seen.push(1));
  s.logger.log('publish.failed');
  s.logger.log('action', { kind: 'snooze' });
  stop();

  expect(s.proof.actions()).toHaveLength(1);
  expect(seen).toHaveLength(2);
});

it('ReminderSetup asks the phone and opens its pages', async () => {
  const opened: string[] = [];
  const status = {
    notifications: true,
    channelOn: true,
    exactAlarms: true,
    batteryUnrestricted: false,
  };
  const setup = new ReminderSetup({
    status: async () => status,
    openSettings: async (page) => void opened.push(page),
    scheduleTest: async () => undefined,
  });

  await setup.open('battery');

  expect(await setup.status()).toEqual(status);
  expect(opened).toEqual(['battery']);
});

const refuse = async () => ({ result: 'older_store' as const });

const crash = async (): Promise<never> => {
  throw new Error('native broke');
};

const picked = async () => {
  const s = await proofWith();
  const file = `packs/${PROOF_PACK_ID}/sounds/h.wav`;
  s.sounds.picked = 'content://picked';
  s.soundTools.answer = { file, hash: 'h', type: 'wav', bytes: 1, durationMs: 1 };
  return s;
};

it('proof changes with an accepted publish report nothing', async () => {
  const s = await picked();

  expect((await s.proof.setReminder(2)).problem).toBeUndefined();
  expect(await s.proof.chooseSound()).toBeNull();
  expect(await s.proof.useCrewTone()).toBeUndefined();
});

it.each([
  ['refused', refuse],
  ['that throws', crash],
])('proof changes with a publish %s report it and stay saved', async (_, publish) => {
  const s = await picked();
  s.native.publish = publish;

  expect(await s.proof.setReminder(2)).toEqual({
    dueAt: new Date(2026, 11, 24, 14, 13).getTime(),
    problem: notAcceptedText.reminder,
  });
  expect(await s.proof.chooseSound()).toBe(notAcceptedText.sound);
  expect(await s.proof.sound()).toBe('file');
  expect(await s.proof.useCrewTone()).toBe(notAcceptedText.sound);
  expect(await s.proof.sound()).toBe('crew');
  expect((await s.store.all()).map((t) => t.id)).toEqual([ID]);
});

it('setReminder refused with newer_actions and then accepted reports nothing', async () => {
  const s = await proofWith();
  let taps = 1;
  s.native.beforePublish = () => {
    if (taps-- > 0) s.native.pending.push(action());
  };

  expect((await s.proof.setReminder(2)).problem).toBeUndefined();
  expect(s.native.published).toHaveLength(2);
});

it('two changes in quick succession each get the answer of their own publish', async () => {
  const s = await proofWith();
  const real = s.native.publish.bind(s.native);
  let calls = 0;
  let running = 0;
  let most = 0;
  s.native.publish = async (p) => {
    calls += 1;
    const first = calls === 1;
    running += 1;
    most = Math.max(most, running);
    await new Promise((resolve) => setImmediate(resolve));
    running -= 1;
    return first ? refuse() : real(p);
  };

  const answers = await Promise.all([
    s.proof.setReminder(2).then((r) => r.problem),
    s.proof.useCrewTone(),
  ]);

  expect(answers.filter((a) => a !== undefined)).toHaveLength(1);
  expect(calls).toBe(2);
  expect(most).toBe(1);
});

it.each([
  {
    name: 'across midnight',
    from: [dayOf(2026, 12, 24), clockOf(23, 59)],
    minutes: 2,
    stored: '2026-12-25T00:02',
    due: '2026-12-24T23:02Z',
  },
  {
    name: 'into a skipped hour',
    from: [dayOf(2027, 3, 28), clockOf(1, 30)],
    minutes: 60,
    stored: '2027-03-28T02:31',
    due: '2027-03-28T01:31Z',
  },
  {
    name: 'into a repeated hour',
    from: [dayOf(2027, 10, 31), clockOf(1, 30)],
    minutes: 60,
    stored: '2027-10-31T02:31',
    due: '2027-10-31T00:31Z',
  },
] as const)('setReminder $name answers when the stored time is due', async (c) => {
  const s = await proofWith();
  const [day, time] = c.from;
  // Five seconds past the minute, so the stored time is rounded up.
  s.clock.value = { ms: 5000, day, time };

  const { dueAt } = await s.proof.setReminder(c.minutes);

  const [task] = await s.store.all();
  expect(`${task?.day}T${task?.time}`).toBe(c.stored);
  expect(dueAt).toBe(Date.parse(c.due));
});

it('chooseSound when the old file cannot be removed still succeeds and logs it', async () => {
  const s = await picked();
  s.sounds.removeOthers = () => {
    throw Object.assign(new Error('busy'), { code: 'EBUSY' });
  };

  expect(await s.proof.chooseSound()).toBeNull();

  expect(s.logger.lines.at(-1)).toMatchObject({
    event: 'sound.cleanup_failed',
    data: { code: 'EBUSY' },
  });
});
