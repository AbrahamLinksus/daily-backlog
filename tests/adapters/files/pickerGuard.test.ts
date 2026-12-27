/** One picker at a time, whichever adapter opens it. */
import { beforeEach, expect, it, jest } from '@jest/globals';

import { GuardedFolderAccess } from '../../../src/adapters/files/guardedFolderAccess';
import { PickerGuard } from '../../../src/adapters/files/pickerGuard';
import { ExpoPackPickers } from '../../../src/adapters/files/pickers';
import { ExpoPickedFiles } from '../../../src/adapters/files/restoreFiles';
import { FakeNativeFolder } from '../../fakes/fakeNativeFolder';

/** Every launcher of both libraries. */
const mockLaunch = jest.fn<() => Promise<unknown>>();

jest.mock('expo-file-system', () => ({
  File: { pickFileAsync: () => mockLaunch() },
  Directory: { pickDirectoryAsync: () => mockLaunch() },
}));
jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: () => mockLaunch() }));

const FOLDER = 'content://com.android.externalstorage.documents/tree/primary%3AMadeUp';

function all() {
  const guard = new PickerGuard();
  const pack = new ExpoPackPickers(guard);
  const restore = new ExpoPickedFiles(guard);
  const backup = new GuardedFolderAccess(new FakeNativeFolder(), guard);
  return {
    picture: () => pack.pickPicture(),
    sound: () => pack.pickSound(),
    packFile: () => pack.pickPackFile(),
    packFolder: () => pack.pickFolder(),
    backupFile: () => restore.pick(),
    backupFolder: () => backup.pick(),
  };
}

const NAMES = ['picture', 'sound', 'packFile', 'packFolder', 'backupFile', 'backupFolder'] as const;

beforeEach(() => {
  mockLaunch.mockReset();
});

it.each(NAMES)('while %s is open no other picker opens, and each answers null', async (first) => {
  let choose: (value: unknown) => void = () => undefined;
  mockLaunch.mockReturnValueOnce(new Promise((resolve) => (choose = resolve)));
  const pickers = all();

  const waiting = pickers[first]();
  const others = await Promise.all(NAMES.map((name) => pickers[name]()));
  choose({ uri: FOLDER, canceled: false, assets: [{ uri: FOLDER }] });

  expect(others).toEqual(NAMES.map(() => null));
  expect(mockLaunch).toHaveBeenCalledTimes(1);
  await expect(waiting).resolves.toBe(FOLDER);
});

it.each([
  ['a choice', () => Promise.resolve({ uri: 'content://made-up/a' })],
  ['a failure', () => Promise.reject(new Error('no picker'))],
])('a picker opens again after %s', async (_after, first) => {
  mockLaunch.mockImplementationOnce(first);
  mockLaunch.mockResolvedValue({ uri: 'content://made-up/b' });
  const pickers = all();
  await pickers.sound().catch(() => undefined);

  await expect(pickers.backupFile()).resolves.toBe('content://made-up/b');
});

it('a picker that throws at once does not stay marked open', async () => {
  const guard = new PickerGuard();
  await expect(
    guard.run(() => {
      throw new Error('x');
    }),
  ).rejects.toThrow('x');

  await expect(guard.run(async () => 'y')).resolves.toBe('y');
});
