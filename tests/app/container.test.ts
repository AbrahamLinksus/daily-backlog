import { expect, it, jest } from '@jest/globals';

import { getContainer } from '../../src/app/container';

const mockWritten: string[] = [];

jest.mock('expo', () => ({
  requireNativeModule: () => {
    throw Object.assign(new Error('no module here'), { code: 'ERR_NO_MODULE' });
  },
}));
jest.mock('expo-sqlite', () => ({}));
// Both ask for native modules of their own as they load.
jest.mock('expo/fetch', () => ({}));
jest.mock('expo-secure-store', () => ({}));
// Asks for its own native module as it loads, which is not the one under test.
jest.mock('expo-image-picker', () => ({}));
jest.mock('expo-file-system', () => ({
  Paths: { document: 'doc' },
  File: class {
    exists = false;
    writeSync = (text: string) => void mockWritten.push(text);
  },
}));

it('getContainer after a failed start logs the code only and tries again', async () => {
  await expect(getContainer()).rejects.toThrow('no module here');
  await expect(getContainer()).rejects.toThrow('no module here');

  expect(mockWritten).toHaveLength(2);
  expect(JSON.parse(mockWritten[0] ?? '')).toMatchObject({
    event: 'start.failed',
    data: { code: 'ERR_NO_MODULE' },
  });
});
