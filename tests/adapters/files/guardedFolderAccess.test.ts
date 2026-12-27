/** The folder check after the picker holds no other picker shut. */
import { beforeEach, expect, it, jest } from '@jest/globals';

import { GuardedFolderAccess } from '../../../src/adapters/files/guardedFolderAccess';
import { PickerGuard } from '../../../src/adapters/files/pickerGuard';
import { FakeNativeFolder } from '../../fakes/fakeNativeFolder';

const mockLaunch = jest.fn<() => Promise<{ uri: string }>>();

jest.mock('expo-file-system', () => ({
  Directory: { pickDirectoryAsync: () => mockLaunch() },
}));

/** The check of the folder `slow` answers only when `finish` is called. */
class SlowFolder extends FakeNativeFolder {
  finish: () => void = () => undefined;

  override async checkFolder(folder: string) {
    if (folder === 'slow') await new Promise<void>((resolve) => (this.finish = resolve));
    return super.checkFolder(folder);
  }
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

let native: SlowFolder;
let guard: PickerGuard;
let folders: GuardedFolderAccess;

beforeEach(() => {
  mockLaunch.mockReset();
  native = new SlowFolder();
  guard = new PickerGuard();
  folders = new GuardedFolderAccess(native, guard);
});

it('lets another picker open while a slow folder is checked', async () => {
  mockLaunch.mockResolvedValueOnce({ uri: 'slow' });
  const choosing = folders.pick();
  await settle();

  await expect(guard.run(async () => 'other')).resolves.toBe('other');

  native.finish();
  await expect(choosing).resolves.toBe('slow');
});

it('drops a choice whose check ends after a newer folder was chosen', async () => {
  mockLaunch.mockResolvedValueOnce({ uri: 'slow' }).mockResolvedValueOnce({ uri: 'newer' });
  const older = folders.pick();
  await settle();

  await expect(folders.pick()).resolves.toBe('newer');
  native.finish();

  await expect(older).resolves.toBeNull();
});

it('keeps a choice when a later picker is only closed', async () => {
  const closed = new Error('The file picker was cancelled by the user');
  mockLaunch.mockResolvedValueOnce({ uri: 'slow' }).mockRejectedValueOnce(closed);
  const older = folders.pick();
  await settle();

  await expect(folders.pick()).resolves.toBeNull();
  native.finish();

  await expect(older).resolves.toBe('slow');
});
