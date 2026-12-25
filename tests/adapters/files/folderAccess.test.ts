import { beforeEach, expect, it, jest } from '@jest/globals';

import { ExpoFolderAccess } from '../../../src/adapters/files/folderAccess';

const ROOT = 'content://com.android.externalstorage.documents/tree/primary%3ABackups';
const FOLDER = `${ROOT}/document/primary%3ABackups/`;
const mockUriOf = (name: string) => `${FOLDER.slice(0, -1)}%2F${encodeURIComponent(name)}`;

/** Address to content; enough of expo-file-system for the adapter. `null` = a folder. */
const mockDisk = new Map<string, string | null>();
const mockState = { missing: false, rename: null as string | null, pick: '' as string | Error };

async function mockPickDirectory() {
  if (typeof mockState.pick !== 'string') throw mockState.pick;
  return { uri: mockState.pick };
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
    delete = () => void mockDisk.delete(this.uri);
    open(mode: string) {
      if (mode !== 'wt') throw new Error('must truncate');
      return {
        writeBytes: async (bytes: Uint8Array) =>
          void mockDisk.set(this.uri, new TextDecoder().decode(bytes)),
        close: () => {},
      };
    }
  }
  class Directory extends Entry {
    static pickDirectoryAsync = mockPickDirectory;
    get exists() {
      return !mockState.missing;
    }
    list() {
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
  Object.assign(mockState, { missing: false, rename: null, pick: FOLDER });
});

it('pick gives the folder, and null when the picker is closed', async () => {
  expect(await folders.pick()).toBe(FOLDER);

  mockState.pick = Object.assign(new Error('closed'), { code: 'ERR_PICKER_CANCELLED' });
  expect(await folders.pick()).toBeNull();

  mockState.pick = new Error('broken');
  await expect(folders.pick()).rejects.toThrow('broken');
});

it('names lists the files and no folder', async () => {
  mockDisk.set(mockUriOf('a b (1).json'), 'x').set(mockUriOf('backlog-2026-12-01.json'), null);

  expect(await folders.names(FOLDER)).toEqual(['a b (1).json']);
});

it('names reads a file in the root of a card', async () => {
  mockDisk.set(`${ROOT}/document/1A2B-3C4D%3A${NAME}`, 'x');

  expect(await folders.names(FOLDER)).toEqual([NAME]);
});

it('write makes the file, then replaces all of it', async () => {
  await folders.write(FOLDER, NAME, 'a long first text \u{1F4DE}');
  await folders.write(FOLDER, NAME, 'short');

  expect([...mockDisk]).toEqual([[mockUriOf(NAME), 'short']]);
  expect(await folders.read(FOLDER, NAME)).toBe('short');
});

it('write fails when the folder gives the new file another name', async () => {
  mockState.rename = 'backlog-2026-12-24 (1).json';

  await expect(folders.write(FOLDER, NAME, 'x')).rejects.toThrow();
});

it('read of a missing file fails', async () => {
  await expect(folders.read(FOLDER, NAME)).rejects.toThrow();
});

it('remove deletes that file only, and never a folder', async () => {
  const other = mockUriOf('backlog-2026-12-24 (1).json');
  mockDisk.set(mockUriOf(NAME), 'x').set(other, 'y').set(mockUriOf('sub'), null);

  await folders.remove(FOLDER, NAME);
  await folders.remove(FOLDER, NAME);
  await folders.remove(FOLDER, 'sub');

  expect([...mockDisk.keys()]).toEqual([other, mockUriOf('sub')]);
});

it('a folder that is gone fails instead of looking empty', async () => {
  mockState.missing = true;

  await expect(folders.names(FOLDER)).rejects.toThrow();
  await expect(folders.write(FOLDER, NAME, 'x')).rejects.toThrow();
  expect(mockDisk.size).toBe(0);
});

it('a folder whose addresses do not carry file names is refused', async () => {
  const downloads = 'content://com.android.providers.downloads.documents/tree/msd%3A12';

  await expect(folders.names(downloads)).rejects.toThrow();
  await expect(folders.write(downloads, NAME, 'x')).rejects.toThrow();
  expect(mockDisk.size).toBe(0);
});
