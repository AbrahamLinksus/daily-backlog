import { beforeEach, expect, it, jest } from '@jest/globals';

import { ExpoFolderAccess } from '../../../src/adapters/files/folderAccess';
import { NativeDataError } from '../../../src/adapters/native/parse';
import { FolderNotSupportedError } from '../../../src/domain/errors';
import { FakeNativeFolder } from '../../fakes/fakeNativeFolder';

const FOLDER = 'content://made-up.cloud/tree/a1';
const NAME = 'backlog-2026-12-24.json';

const mockPicker = { answer: '' as string | Error };

jest.mock('expo-file-system', () => ({
  Directory: {
    pickDirectoryAsync: async () => {
      if (typeof mockPicker.answer !== 'string') throw mockPicker.answer;
      return { uri: mockPicker.answer };
    },
  },
}));

let native: FakeNativeFolder;
let folders: ExpoFolderAccess;

beforeEach(() => {
  mockPicker.answer = FOLDER;
  native = new FakeNativeFolder();
  folders = new ExpoFolderAccess(native);
});

const only = async () => {
  const [file] = (await folders.files(FOLDER)).files;
  if (!file) throw new Error('no file');
  return file;
};

it('pick gives any folder that can be listed and written to', async () => {
  expect(await folders.pick()).toBe(FOLDER);
  expect(native.checked).toEqual([FOLDER]);
});

it('pick passes on a failure of the picker', async () => {
  mockPicker.answer = new Error('broken');

  await expect(folders.pick()).rejects.toThrow('broken');
});

it.each([
  ['the code', { code: 'ERR_PICKER_CANCELLED' }],
  ['the message, when the code was renamed', { code: 'ERR_A' }],
])('pick gives null when the picker is closed, known by %s', async (_by, extra) => {
  const message = extra.code === 'ERR_A' ? 'The file picker was cancelled by the user' : 'closed';
  mockPicker.answer = Object.assign(new Error(`Call rejected. Caused by: ${message}`), extra);

  expect(await folders.pick()).toBeNull();
});

it.each(['read-only', 'no answer'] as const)('pick refuses a folder: %s', async (fault) => {
  if (fault === 'read-only') native.usable = false;
  else native.broken = true;

  await expect(folders.pick()).rejects.toThrow(FolderNotSupportedError);
});

it('files lists names as the folder gives them, and no folder', async () => {
  native.add('a b (1).json', 'x');
  native.add('sub', null);

  const listing = await folders.files(FOLDER);

  expect(listing.files.map((file) => file.name)).toEqual(['a b (1).json']);
  expect(listing.complete).toBe(true);
});

it('two files of one name are read and removed each by its own address', async () => {
  native.add(NAME, 'first');
  native.add(NAME, 'second');

  const [first, second] = (await folders.files(FOLDER)).files;
  await second?.remove();

  expect(await first?.read()).toBe('first');
  expect(native.texts()).toEqual(['first']);
});

it('a file renamed since it was listed is not removed', async () => {
  const uri = native.add(NAME, 'x');
  const file = await only();
  native.rename(uri, 'keep this.json');

  await expect(file.remove()).rejects.toThrow();

  expect(native.texts()).toEqual(['x']);
});

it('a file from an incomplete listing is not removed', async () => {
  native.add(NAME, 'x');
  native.complete = false;

  await expect((await only()).remove()).rejects.toThrow();

  expect((await folders.files(FOLDER)).complete).toBe(false);
  expect(native.texts()).toEqual(['x']);
});

it('a new file is written, then all of it replaced, without listing', async () => {
  const file = await folders.create(FOLDER, NAME);
  await file.write('a long first text \u{1F4DE}');
  await file.write('short');

  expect(file.name).toBe(NAME);
  expect(await file.read()).toBe('short');
  expect(native.texts()).toEqual(['short']);
  expect(native.listings).toBe(0);
});

it('fails when the folder cannot be reached', async () => {
  native.broken = true;

  await expect(folders.files(FOLDER)).rejects.toThrow();
  await expect(folders.create(FOLDER, NAME)).rejects.toThrow();
});

it.each([
  ['another version', '{"version":2,"complete":true,"files":[]}'],
  ['no word on completeness', '{"version":1,"files":[]}'],
  ['a file without an address', '{"version":1,"complete":true,"files":[{"name":"a"}]}'],
])('files refuses a listing with %s', async (_what, json) => {
  native.listFolder = async () => json;

  await expect(folders.files(FOLDER)).rejects.toThrow(NativeDataError);
});
