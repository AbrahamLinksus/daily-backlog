/** `log.jsonl` as the app writes it: nothing of the owner's in it, and it stays small. */
import { afterEach, beforeEach, expect, it, jest } from '@jest/globals';

import { FileLogger } from '../../../src/adapters/files/fileLogger';
import { ActionDrain } from '../../../src/services/drain';
import { Publisher } from '../../../src/services/publisher';
import { action, FakeNative, TASK_ID } from '../../fakes/fakeNative';
import { FakeClock } from '../../fakes/fakes';
import { packShelf, soundPack } from '../../fakes/fakePacks';
import { silenceRetries } from '../../fakes/retries';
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

const made: Publisher[] = [];

beforeEach(() => mockDisk.clear());
afterEach(() => made.splice(0).forEach(silenceRetries));

/** The services with the real log file behind them. */
async function app() {
  const s = await services();
  const logger = new FileLogger(new FakeClock());
  const native = new FakeNative();
  const drain = new ActionDrain({ store: s.store, bridge: native, logger, clock: s.clock });
  const shelf = packShelf(logger);
  const publisher = new Publisher({
    store: s.store,
    drain,
    bridge: native,
    clock: s.clock,
    logger,
    packs: shelf.reader,
    connected: () => true,
  });
  made.push(publisher);
  return { s, logger, native, shelf, publisher };
}

it('taps, failures and file sounds log no title, note, file name, path or key', async () => {
  const { s, logger, native, shelf, publisher } = await app();
  await s.store.mutate(async (tx) => {
    await tx.put(task({ id: TASK_ID, title: 'Secret title', notes: 'Secret note' }));
    await tx.setSetting('selectedPackId', 'p');
  });
  shelf.add(soundPack('p', 'packs/p/sounds/secret-file.wav'));
  native.pending = [action({ kind: 'snooze' })];

  await publisher.publish();
  shelf.files.uri = () => {
    throw leak();
  };
  native.beforePublish = () => {
    throw leak();
  };
  await publisher.publish();
  native.readActions = async () => {
    throw leak();
  };
  await publisher.publish();

  expect(logger.entries().map((e) => e.event)).toEqual(
    expect.arrayContaining(['action', 'sound.unreadable', 'publish.failed']),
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
