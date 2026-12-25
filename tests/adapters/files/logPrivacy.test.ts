/** `log.jsonl` as the app writes it: nothing of the owner's in it, and it stays small. */
import { beforeEach, expect, it, jest } from '@jest/globals';

import { FileLogger } from '../../../src/adapters/files/fileLogger';
import { ActionDrain } from '../../../src/services/drain';
import { ProofSetup } from '../../../src/services/proofSetup';
import { Publisher } from '../../../src/services/publisher';
import { action, FakeNative, TASK_ID } from '../../fakes/fakeNative';
import { FakeClock, FakeSoundFiles, FakeSoundTools } from '../../fakes/fakes';
import { servicesFixture } from '../../services/setup';
import { task } from '../sqlite/fixtures';

const mockDisk = new Map<string, string>();

jest.mock('expo-file-system', () => {
  class File {
    path: string;
    constructor(_root: string, path: string) {
      this.path = path;
    }
    get exists() {
      return mockDisk.has(this.path);
    }
    textSync = () => mockDisk.get(this.path) ?? '';
    writeSync = (text: string) => void mockDisk.set(this.path, text);
  }
  return { File, Paths: { document: 'doc' } };
});

const PRIVATE = ['Secret title', 'Secret note', 'secret-file', 'content://', 'test-key'];
const leak = () => new Error(PRIVATE.join(' '));
const services = servicesFixture();
const log = () => mockDisk.get('log.jsonl') ?? '';

beforeEach(() => mockDisk.clear());

/** The services with the real log file behind them. */
async function app() {
  const s = await services();
  const logger = new FileLogger(new FakeClock());
  const native = new FakeNative();
  const drain = new ActionDrain({ store: s.store, bridge: native, logger });
  const sounds = new FakeSoundFiles();
  const publisher = new Publisher({
    store: s.store,
    drain,
    bridge: native,
    clock: s.clock,
    logger,
    sounds,
    connected: () => true,
  });
  const soundTools = new FakeSoundTools();
  const proof = new ProofSetup({
    store: s.store,
    publisher,
    clock: s.clock,
    ids: { newId: () => TASK_ID },
    logger,
    soundTools,
    soundFiles: sounds,
  });
  return { s, logger, native, sounds, soundTools, publisher, proof };
}

it('taps, failures and sound choices log no title, note, file name, path or key', async () => {
  const { s, logger, native, sounds, soundTools, publisher, proof } = await app();
  await s.store.mutate((tx) =>
    tx.put(task({ id: TASK_ID, title: 'Secret title', notes: 'Secret note' })),
  );
  sounds.picked = 'content://media/secret-file.wav';
  soundTools.answer = {
    file: 'packs/p/sounds/secret-file.wav',
    hash: 'h',
    type: 'wav',
    bytes: 1,
    durationMs: 1,
  };
  native.pending = [action({ kind: 'snooze' })];

  await proof.chooseSound();
  native.beforePublish = () => {
    throw leak();
  };
  await publisher.publish();
  native.readActions = async () => {
    throw leak();
  };
  await publisher.publish();

  expect(logger.entries().map((e) => e.event)).toEqual(
    expect.arrayContaining(['action', 'publish.failed']),
  );
  for (const word of PRIVATE) expect(log()).not.toContain(word);
});

it('thousands of failures leave 200 short lines', () => {
  const logger = new FileLogger(new FakeClock());
  for (let i = 0; i < 1000; i += 1) logger.log('publish.failed', { code: 'ERR_BAD_PAYLOAD' });

  expect(log().split('\n')).toHaveLength(200);
  expect(log().length).toBeLessThan(40_000);
});

it('a damaged, overlong file is cut back at the next line', () => {
  mockDisk.set('log.jsonl', `${'rubbish\n'.repeat(5000)}{"at":1,"event":"a","data":{}}\n{"at":`);
  const logger = new FileLogger(new FakeClock());

  logger.log('publish.gave_up');

  expect(log().split('\n')).toHaveLength(2);
});
