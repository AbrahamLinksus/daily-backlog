import { beforeEach, expect, it, jest } from '@jest/globals';

import { PickerGuard } from '../../../src/adapters/files/pickerGuard';
import {
  ExpoPickedFiles,
  ExpoSafetyCopies,
  MAX_BACKUP_BYTES,
} from '../../../src/adapters/files/restoreFiles';
import { FilePickerError } from '../../../src/domain/errors';

/** Sizes that differ from the text's, for a file too large to make. */
const mockSizes = new Map<string, number>();
/** Path to text; enough of expo-file-system for the adapter. */
const mockDisk = new Map<string, string>();
const mockFolders = new Set<string>();
/** What the next pick gives, and what was asked of the picker. */
const mockPick = jest.fn<(start: unknown, type: string) => Promise<unknown>>();

jest.mock('expo-file-system', () => {
  class Entry {
    path: string;
    constructor(...parts: (string | { path: string })[]) {
      this.path = parts.map((p) => (typeof p === 'string' ? p : p.path)).join('/');
    }
    get name() {
      return this.path.split('/').at(-1);
    }
  }
  class File extends Entry {
    static pickFileAsync = (start: unknown, type: string) => mockPick(start, type);
    get size() {
      return mockSizes.get(this.path) ?? mockDisk.get(this.path)?.length ?? 0;
    }
    create() {
      if (mockDisk.has(this.path)) throw new Error('exists');
      mockDisk.set(this.path, '');
    }
    text = async () => mockDisk.get(this.path) ?? Promise.reject(new Error('missing'));
    write = async (text: string) => void mockDisk.set(this.path, text);
    delete = () => void mockDisk.delete(this.path);
  }
  class Directory extends Entry {
    get exists() {
      return mockFolders.has(this.path);
    }
    create = () => void mockFolders.add(this.path);
    list = () =>
      [...mockDisk.keys()].filter((p) => p.startsWith(`${this.path}/`)).map((p) => new File(p));
  }
  return { File, Directory, Paths: { document: 'doc' } };
});

const picked = () => new ExpoPickedFiles(new PickerGuard());

beforeEach(() => {
  mockDisk.clear();
  mockFolders.clear();
  mockSizes.clear();
  mockPick.mockReset();
});

it('reads the picked file', async () => {
  mockDisk.set('content://made-up/file', 'text');

  await expect(picked().read('content://made-up/file')).resolves.toBe('text');
  await expect(picked().read('content://made-up/none')).rejects.toThrow();
});

it('makes, lists and removes safety copies in the private folder', async () => {
  const copies = new ExpoSafetyCopies();
  await expect(copies.files()).resolves.toEqual([]);

  const file = await copies.create('before-restore-1.json');
  await file.write('text');

  expect(mockDisk.get('doc/safety-copies/before-restore-1.json')).toBe('text');
  const [listed] = await copies.files();
  expect(listed?.name).toBe('before-restore-1.json');
  await expect(listed?.read()).resolves.toBe('text');
  await listed?.remove();
  expect(mockDisk.size).toBe(0);
});

it('never writes over a copy', async () => {
  const copies = new ExpoSafetyCopies();
  await copies.create('before-restore-1.json');

  await expect(copies.create('before-restore-1.json')).rejects.toThrow();
});

it('picks one file of any type and gives its address', async () => {
  mockPick.mockResolvedValue({ uri: 'content://made-up/file' });

  await expect(picked().pick()).resolves.toBe('content://made-up/file');
  expect(mockPick).toHaveBeenCalledWith(undefined, '*/*');
});

it.each([
  ['its code', Object.assign(new Error('x'), { code: 'ERR_PICKER_CANCELLED' })],
  ['its message', new Error('The file picker was cancelled by the user')],
])('gives null for a picker closed, told by %s', async (_by, error) => {
  mockPick.mockRejectedValue(error);

  await expect(picked().pick()).resolves.toBeNull();
});

it('answers a failed picker with our own error, without the words of the library', async () => {
  const words = 'no activity for content://made-up/private';
  mockPick.mockRejectedValue(Object.assign(new Error(words), { code: 'ERR_NO_ACTIVITY' }));

  const error: unknown = await picked()
    .pick()
    .catch((e: unknown) => e);

  expect(error).toBeInstanceOf(FilePickerError);
  expect(error).toMatchObject({ code: 'ERR_NO_ACTIVITY' });
  expect(error).not.toHaveProperty('cause');
  expect(String(error)).not.toContain('made-up');
});

it('opens one picker for a double tap, and only the first gets the choice', async () => {
  let choose: (value: unknown) => void = () => {};
  mockPick.mockReturnValue(new Promise((resolve) => (choose = resolve)));
  const files = picked();

  const both = Promise.all([files.pick(), files.pick()]);
  choose({ uri: 'content://made-up/file' });

  await expect(both).resolves.toEqual(['content://made-up/file', null]);
  expect(mockPick).toHaveBeenCalledTimes(1);
});

it.each([
  ['a choice', () => mockPick.mockResolvedValueOnce({ uri: 'a' })],
  ['a failure', () => mockPick.mockRejectedValueOnce(new Error('x'))],
])('opens the picker again after %s', async (_after, first) => {
  first();
  mockPick.mockResolvedValue({ uri: 'b' });
  const files = picked();
  await files.pick().catch(() => {});

  await expect(files.pick()).resolves.toBe('b');
});

it('does not read a file too large to be a backup', async () => {
  mockDisk.set('content://made-up/video', 'x');
  mockSizes.set('content://made-up/video', MAX_BACKUP_BYTES + 1);

  await expect(picked().read('content://made-up/video')).rejects.toThrow('too large');
  mockSizes.set('content://made-up/video', MAX_BACKUP_BYTES);
  await expect(picked().read('content://made-up/video')).resolves.toBe('x');
});
