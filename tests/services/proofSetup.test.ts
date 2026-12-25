import { expect, it } from '@jest/globals';

import { PROOF_PACK_ID, ProofSetup } from '../../src/services/proofSetup';
import { ReminderSetup } from '../../src/services/reminders';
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
