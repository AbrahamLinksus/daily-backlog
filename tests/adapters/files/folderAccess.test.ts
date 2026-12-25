import { beforeEach, expect, it, jest } from '@jest/globals';

import { ExpoFolderAccess } from '../../../src/adapters/files/folderAccess';
import { FolderNotSupportedError } from '../../../src/domain/errors';

const ROOT = 'content://com.android.externalstorage.documents/tree/primary%3ABackups';
const FOLDER = `${ROOT}/document/primary%3ABackups/`;
const mockUriOf = (name: string) => `${FOLDER.slice(0, -1)}%2F${encodeURIComponent(name)}`;

/** Address to content; enough of expo-file-system for the adapter. `null` = a folder. */
const mockDisk = new Map<string, string | null>();
const mockState = {
  missing: false,
  rename: null as string | null,
  pick: '' as string | Error,
  listings: 0,
};

async function mockPickDirectory() {
  if (typeof mockState.pick !== 'string') throw mockState.pick;
  return { uri: mockState.pick };
}

function mockHandle(uri: string, mode: string) {
  if (mode !== 'wt') throw new Error('must truncate');
  return {
    writeBytes: async (bytes: Uint8Array) =>
      void mockDisk.set(uri, new TextDecoder().decode(bytes)),
    close: () => {},
  };
}

jest.mock('expo-file-system', () => {
  class Entry {
    uri: string;
    constructor(uri: string) {
      this.uri = uri;
    }
  }
  class File extends Entry {
    text = async () => mockDisk.get(this.uri) ?? '';
    get size() {
      return mockDisk.get(this.uri)?.length ?? 0;
    }
    delete = () => void mockDisk.delete(this.uri);
    open = (mode: string) => mockHandle(this.uri, mode);
  }
  class Directory extends Entry {
    static pickDirectoryAsync = mockPickDirectory;
    get exists() {
      return !mockState.missing;
    }
    list() {
      mockState.listings += 1;
      return [...mockDisk].map(([uri, text]) =>
        text === null ? new Directory(uri) : new File(uri),
      );
    }
    createFile(name: string, type: string) {
      if (type !== 'application/json') throw new Error('type');
      const uri = mockUriOf(mockState.rename ?? name);
      mockDisk.set(uri, '');
      return new File(uri);
    }
  }
  return { File, Directory, FileMode: { Truncate: 'wt' } };
});

const folders = new ExpoFolderAccess();
const NAME = 'backlog-2026-12-24.json';

beforeEach(() => {
  mockDisk.clear();
  Object.assign(mockState, { missing: false, rename: null, pick: FOLDER, listings: 0 });
});

const named = async (name: string) => {
  const file = (await folders.files(FOLDER)).find((f) => f.name === name);
  if (!file) throw new Error(`no ${name}`);
  return file;
};
const names = async () => (await folders.files(FOLDER)).map((file) => file.name);
const DOWNLOADS = 'content://com.android.providers.downloads.documents/tree/msd%3A12';

it('pick gives the folder', async () => {
  expect(await folders.pick()).toBe(FOLDER);

  mockState.pick = new Error('broken');
  await expect(folders.pick()).rejects.toThrow('broken');
});

it.each([
  ['the code', { code: 'ERR_PICKER_CANCELLED' }],
  ['the message, when the code was renamed', { code: 'ERR_A' }],
])('pick gives null when the picker is closed, known by %s', async (_by, extra) => {
  const message = extra.code === 'ERR_A' ? 'The file picker was cancelled by the user' : 'closed';
  mockState.pick = Object.assign(new Error(`Call rejected. Caused by: ${message}`), extra);

  expect(await folders.pick()).toBeNull();
});

it('pick refuses a folder whose addresses do not carry file names', async () => {
  mockState.pick = DOWNLOADS;

  await expect(folders.pick()).rejects.toThrow(FolderNotSupportedError);
});

it('files lists the files and no folder', async () => {
  mockDisk.set(mockUriOf('a b (1).json'), 'x').set(mockUriOf('backlog-2026-12-01.json'), null);

  expect(await names()).toEqual(['a b (1).json']);
});

it('files reads the name of a file in the root of a card', async () => {
  mockDisk.set(`${ROOT}/document/1A2B-3C4D%3A${NAME}`, 'x');

  expect(await names()).toEqual([NAME]);
});

it('a new file is written, then all of it replaced, without listing again', async () => {
  const file = await folders.create(FOLDER, NAME);
  await file.write('a long first text \u{1F4DE}');
  await file.write('short');

  expect([...mockDisk]).toEqual([[mockUriOf(NAME), 'short']]);
  expect(await file.read()).toBe('short');
  expect(mockState.listings).toBe(0);
});

it('create removes the empty file it made under another name, and no other', async () => {
  const theirs = mockUriOf('backlog-2026-12-24 (1).json');
  mockDisk.set(theirs, '');
  mockState.rename = 'backlog-2026-12-24 (2).json';

  await expect(folders.create(FOLDER, NAME)).rejects.toThrow();

  expect([...mockDisk.keys()]).toEqual([theirs]);
});

it('remove deletes that file only', async () => {
  const other = mockUriOf('backlog-2026-12-24 (1).json');
  mockDisk.set(mockUriOf(NAME), 'x').set(other, 'y').set(mockUriOf('sub'), null);

  await (await named(NAME)).remove();

  expect([...mockDisk.keys()]).toEqual([other, mockUriOf('sub')]);
});

it('a folder that is gone fails instead of looking empty', async () => {
  mockState.missing = true;

  await expect(folders.files(FOLDER)).rejects.toThrow();
  await expect(folders.create(FOLDER, NAME)).rejects.toThrow();
  expect(mockDisk.size).toBe(0);
});

it('a stored folder that cannot work is neither listed nor written', async () => {
  await expect(folders.files(DOWNLOADS)).rejects.toThrow(FolderNotSupportedError);
  await expect(folders.create(DOWNLOADS, NAME)).rejects.toThrow(FolderNotSupportedError);
  expect(mockDisk.size).toBe(0);
});
