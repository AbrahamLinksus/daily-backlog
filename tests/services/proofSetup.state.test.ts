import { expect, it } from '@jest/globals';

import { PROOF_PACK_ID, ProofSetup } from '../../src/services/proofSetup';
import { FakeSoundTools } from '../fakes/fakes';
import { servicesFixture } from './setup';

const path = (name: string) => `packs/${PROOF_PACK_ID}/sounds/${name}.wav`;
const fileSound = (name: string) => ({ kind: 'file' as const, path: path(name), hash: name });

const services = servicesFixture();
const proofWith = async () => {
  const s = await services();
  const soundTools = new FakeSoundTools();
  soundTools.answer = { file: path('new'), hash: 'new', type: 'wav', bytes: 1, durationMs: 1 };
  s.sounds.picked = 'content://picked';
  const proof = new ProofSetup({
    store: s.store,
    publisher: s.publisher,
    clock: s.clock,
    ids: { newId: () => '00000000-0000-4000-8000-000000000009' },
    logger: s.logger,
    soundTools,
    soundFiles: s.sounds,
  });
  return { ...s, proof };
};

const unreadable = () => {
  throw Object.assign(new Error('no access'), { code: 'EACCES' });
};

it('events gives the newest 10 entries but taps, newest first, with codes only', async () => {
  const s = await proofWith();
  for (let n = 0; n < 11; n += 1) s.logger.log(`e${n}`);
  s.logger.log('action', { kind: 'snooze' });
  s.logger.log('publish.failed', { code: 'ERR_BAD_PAYLOAD', count: 3 });

  const events = await s.proof.events();

  expect(events).toHaveLength(10);
  expect(events[0]).toEqual({ at: 1, code: 'publish.failed ERR_BAD_PAYLOAD' });
  expect(events[1]).toEqual({ at: 1, code: 'e10' });
  expect(events.at(-1)).toEqual({ at: 1, code: 'e2' });
});

it('soundMissing is false for a Crew tone and for a file that is there', async () => {
  const s = await proofWith();

  expect(await s.proof.soundMissing()).toBe(false);
  await s.proof.chooseSound();
  s.sounds.stored = fileSound('new');
  expect(await s.proof.soundMissing()).toBe(false);
});

it.each([
  ['is gone', () => null],
  ['cannot be read', unreadable],
])('soundMissing is true when the chosen file %s', async (_, newest) => {
  const s = await proofWith();
  await s.proof.chooseSound();
  s.sounds.newest = newest;

  expect(await s.proof.soundMissing()).toBe(true);
});

it.each([
  ['keeps only the file that was there', fileSound('old'), path('old')],
  ['removes the new file when none was there', null, ''],
  ['keeps the new file when it was already there', fileSound('new'), path('new')],
])('chooseSound whose store write fails %s', async (_, before, kept) => {
  const s = await proofWith();
  s.sounds.stored = before;
  s.store.mutate = async () => Promise.reject(new Error('disk full'));

  await expect(s.proof.chooseSound()).rejects.toThrow('disk full');

  expect(s.sounds.kept).toEqual([kept]);
});

it('chooseSound whose store write fails removes nothing if the folder was unreadable', async () => {
  const s = await proofWith();
  s.sounds.newest = unreadable;
  s.store.mutate = async () => Promise.reject(new Error('disk full'));

  await expect(s.proof.chooseSound()).rejects.toThrow('disk full');

  expect(s.sounds.kept).toEqual([]);
});
