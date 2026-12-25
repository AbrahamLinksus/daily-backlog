import { beforeEach, expect, it, jest } from '@jest/globals';

import { FileLogger } from '../../../src/adapters/files/fileLogger';
import { FakeClock } from '../../fakes/fakes';

/** Path to content; enough of expo-file-system for the logger. */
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
  mockDisk.set('log.jsonl', 'no\n{"at":1}\n5');

  expect(new FileLogger(new FakeClock()).entries()).toEqual([]);
});
