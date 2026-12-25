import { beforeEach, expect, it, jest } from '@jest/globals';

import { FileLogger } from '../../../src/adapters/files/fileLogger';
import { ExpoSoundFiles } from '../../../src/adapters/files/soundFiles';
import { FakeClock } from '../../fakes/fakes';

/** Path to content and time; enough of expo-file-system for the two adapters. */
const mockDisk = new Map<string, { text: string; at: number }>();
let mockPicked: { canceled: boolean; result: { uri: string } | null };

jest.mock('expo-file-system', () => {
  class File {
    path: string;
    constructor(_root: string, path: string) {
      this.path = path;
    }
    static pickFileAsync = async () => mockPicked;
    get name() {
      return this.path.split('/').at(-1);
    }
    get exists() {
      return mockDisk.has(this.path);
    }
    get lastModified() {
      return mockDisk.get(this.path)?.at;
    }
    textSync = () => mockDisk.get(this.path)?.text ?? '';
    writeSync = (text: string) => void mockDisk.set(this.path, { text, at: 0 });
    delete = () => void mockDisk.delete(this.path);
  }
  class Directory {
    path: string;
    constructor(_root: string, path: string) {
      this.path = path;
    }
    get exists() {
      return this.list().length > 0;
    }
    list = () =>
      [...mockDisk.keys()]
        .filter((path) => path.startsWith(`${this.path}/`))
        .map((path) => new File('', path));
  }
  return { File, Directory, Paths: { document: 'doc' } };
});

const OLD = 'a'.repeat(64);
const NEW = 'b'.repeat(64);

beforeEach(() => mockDisk.clear());

it('FileLogger keeps the last 200 lines and tells subscribers', async () => {
  const logger = new FileLogger(new FakeClock());
  let told = 0;
  const stop = logger.subscribe(() => (told += 1));

  for (let i = 0; i < 201; i += 1) logger.log('action', { i });
  await Promise.resolve();
  stop();

  expect(logger.entries()).toHaveLength(200);
  expect(logger.entries()[0]).toEqual({ at: 1000, event: 'action', data: { i: 1 } });
  expect(told).toBe(201);
});

it('FileLogger skips a broken line', () => {
  mockDisk.set('log.jsonl', { text: 'no\n{"at":1}\n5', at: 0 });

  expect(new FileLogger(new FakeClock()).entries()).toEqual([]);
});

it('ExpoSoundFiles gives the newest sound and removes the others', () => {
  const files = new ExpoSoundFiles();
  expect(files.newest('p')).toBeNull();
  mockDisk.set(`packs/p/sounds/${OLD}.wav`, { text: '', at: 1 });
  mockDisk.set(`packs/p/sounds/${NEW}.ogg`, { text: '', at: 2 });

  const path = `packs/p/sounds/${NEW}.ogg`;
  expect(files.newest('p')).toEqual({ kind: 'file', path, hash: NEW });
  files.removeOthers('p', path);
  expect([...mockDisk.keys()]).toEqual([path]);
});

it('ExpoSoundFiles pick gives the file or nothing', async () => {
  mockPicked = { canceled: false, result: { uri: 'content://x' } };
  expect(await new ExpoSoundFiles().pick()).toBe('content://x');
  mockPicked = { canceled: true, result: null };
  expect(await new ExpoSoundFiles().pick()).toBeNull();
});
