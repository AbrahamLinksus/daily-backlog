import { beforeEach, expect, it, jest } from '@jest/globals';

import { ExpoPackFiles } from '../../../src/adapters/files/packFiles';

/** Path to size; enough of expo-file-system for the adapter. */
const mockDisk = new Map<string, number>();

type FileClass = new (root: string, path: string) => object;

/** A folder of the mock disk. `Entry` is what it shares with a file of the class `File`. */
function mockDirectory(Entry: new (r: string, p: string) => { path: string }, File: FileClass) {
  const under = (path: string) => [...mockDisk.keys()].filter((p) => p.startsWith(`${path}/`));
  class Directory extends Entry {
    get exists() {
      return under(this.path).length > 0;
    }
    list() {
      const names = under(this.path).map((p) => p.slice(this.path.length + 1).split('/'));
      return [...new Map(names.map((parts) => [parts[0], parts.length]))].map(
        ([name, depth]) => new (depth > 1 ? Directory : File)('', `${this.path}/${name}`),
      );
    }
    delete() {
      under(this.path).forEach((p) => mockDisk.delete(p));
    }
  }
  return Directory;
}

jest.mock('expo-file-system', () => {
  class Entry {
    path: string;
    constructor(_root: string, path: string) {
      this.path = path;
    }
    get name() {
      return this.path.split('/').at(-1);
    }
  }
  class File extends Entry {
    get exists() {
      return mockDisk.has(this.path);
    }
    get size() {
      return mockDisk.get(this.path) ?? 0;
    }
    get uri() {
      return `file:///${this.path}`;
    }
    delete() {
      mockDisk.delete(this.path);
    }
  }
  return { File, Directory: mockDirectory(Entry, File), Paths: { document: 'doc' } };
});

const ID = '00000000-0000-4000-8000-000000000001';
const files = new ExpoPackFiles();

beforeEach(() => mockDisk.clear());

it('uri of a missing or empty file is null', () => {
  mockDisk.set('packs/a/empty', 0).set('packs/a/full', 3);

  expect(files.uri('packs/a/none')).toBeNull();
  expect(files.uri('packs/a/empty')).toBeNull();
  expect(files.uri('packs/a/full')).toBe('file:///packs/a/full');
});

it('folders lists only folders named as a pack id', () => {
  expect(files.folders()).toEqual([]);
  mockDisk.set(`packs/${ID}/x`, 1).set('packs/other/x', 1).set('packs/loose', 1);

  expect(files.folders()).toEqual([ID]);
});

it('removeFolder deletes a pack folder and nothing else', () => {
  mockDisk.set(`packs/${ID}/x`, 1).set('packs/other/x', 1);

  files.removeFolder('other');
  files.removeFolder('..');
  files.removeFolder(ID);
  files.removeFolder(ID);

  expect([...mockDisk.keys()]).toEqual(['packs/other/x']);
});

const HASH = 'a'.repeat(64);

it('stored lists the pictures and sounds of a pack, and no work file', () => {
  const kept = [`packs/${ID}/started.webp`, `packs/${ID}/sounds/${HASH}.wav`];
  [...kept, `packs/${ID}/.new-1.tmp`, `packs/${ID}/.staging/0`, `packs/${ID}/sounds/x`].forEach(
    (path) => mockDisk.set(path, 1),
  );

  expect(files.stored(ID).sort()).toEqual([...kept].sort());
  expect(files.stored('..')).toEqual([]);
});

it('remove deletes one stored file and nothing outside a pack', () => {
  const outside = ['log.jsonl', 'packs/other/a.webp', `packs/${ID}/../../log.jsonl`];
  [...outside, `packs/${ID}/a.webp`].forEach((path) => mockDisk.set(path, 1));

  [...outside, `packs/${ID}/a.webp`, `packs/${ID}/none.webp`].forEach((p) => files.remove(p));

  expect([...mockDisk.keys()]).toEqual(outside);
});

it('size is the bytes of a file, 0 if it is missing', () => {
  mockDisk.set('packs/a/full', 3);

  expect([files.size('packs/a/full'), files.size('packs/a/none')]).toEqual([3, 0]);
});
