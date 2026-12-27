import { beforeEach, expect, it, jest } from '@jest/globals';

import { PickerGuard } from '../../../src/adapters/files/pickerGuard';
import { ExpoPackPickers } from '../../../src/adapters/files/pickers';

const mockFile = jest.fn<(from: undefined, type: string) => Promise<{ uri: string }>>();
const mockFolder = jest.fn<() => Promise<{ uri: string }>>();
const mockImage = jest.fn<(o: unknown) => Promise<unknown>>();

jest.mock('expo-file-system', () => ({
  File: { pickFileAsync: (from: undefined, type: string) => mockFile(from, type) },
  Directory: { pickDirectoryAsync: () => mockFolder() },
}));
jest.mock('expo-image-picker', () => ({
  launchImageLibraryAsync: (o: unknown) => mockImage(o),
}));

const pickers = new ExpoPackPickers(new PickerGuard());

beforeEach(() => {
  jest.resetAllMocks();
});

/** As the library fails when the owner closes a picker; R8 may change the code of a release. */
const closed = (code: string) =>
  Object.assign(new Error('Call failed: The file picker was cancelled by the user'), { code });

it('pickSound offers only audio and gives the chosen address', async () => {
  mockFile.mockResolvedValue({ uri: 'content://s' });

  expect(await pickers.pickSound()).toBe('content://s');
  expect(mockFile).toHaveBeenCalledWith(undefined, 'audio/*');
});

it('pickPicture asks for the file as it is', async () => {
  mockImage.mockResolvedValue({ canceled: false, assets: [{ uri: 'file:///cache/p.gif' }] });

  expect(await pickers.pickPicture()).toBe('file:///cache/p.gif');
  expect(mockImage).toHaveBeenCalledWith({ mediaTypes: ['images'], quality: 1 });
});

it('pickFolder gives the chosen folder', async () => {
  mockFolder.mockResolvedValue({ uri: 'content://folder' });

  expect(await pickers.pickFolder()).toBe('content://folder');
});

it.each(['ERR_PICKER_CANCELLED', 'ERR_A'])('a closed picker gives null (%s)', async (code) => {
  mockFile.mockRejectedValue(closed(code));
  mockFolder.mockRejectedValue(closed(code));
  mockImage.mockResolvedValue({ canceled: true, assets: null });

  const chosen = [
    await pickers.pickSound(),
    await pickers.pickPackFile(),
    await pickers.pickPicture(),
    await pickers.pickFolder(),
  ];

  expect(chosen).toEqual([null, null, null, null]);
});

it.each(['pickSound', 'pickPackFile', 'pickPicture', 'pickFolder'] as const)(
  '%s passes on a picker that fails',
  async (pick) => {
    const failure = new Error('no picker');
    mockFile.mockRejectedValue(failure);
    mockFolder.mockRejectedValue(failure);
    mockImage.mockRejectedValue(failure);

    await expect(pickers[pick]()).rejects.toThrow('no picker');
  },
);
