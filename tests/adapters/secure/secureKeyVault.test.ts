import { beforeEach, describe, expect, jest, test } from '@jest/globals';
import { deleteItemAsync, getItemAsync, setItemAsync } from 'expo-secure-store';

import { SecureKeyVault } from '../../../src/adapters/secure/secureKeyVault';
import { KeyVaultError } from '../../../src/domain/errors';

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
}));

beforeEach(() => {
  jest.resetAllMocks();
});

describe('SecureKeyVault', () => {
  test('saves the key without pasted spaces, reads it and deletes it', async () => {
    jest.mocked(getItemAsync).mockResolvedValue('test-key');
    const vault = new SecureKeyVault();

    await vault.set(' test-key\n');
    const read = await vault.get();
    await vault.clear();

    expect(setItemAsync).toHaveBeenCalledWith('notion_key', 'test-key');
    expect(read).toBe('test-key');
    expect(deleteItemAsync).toHaveBeenCalledWith('notion_key');
  });

  test('a platform error never carries the key on', async () => {
    jest.mocked(setItemAsync).mockRejectedValue(new Error('cannot store test-key'));

    const error = await new SecureKeyVault().set('test-key').catch((e: unknown) => e);

    expect(error).toBeInstanceOf(KeyVaultError);
    expect(String(error)).not.toContain('test-key');
  });

  test('a save that did not stick is reported without the key', async () => {
    jest.mocked(getItemAsync).mockResolvedValue(null);

    const error = await new SecureKeyVault().set('test-key').catch((e: unknown) => e);

    expect(error).toBeInstanceOf(KeyVaultError);
    expect(String(error)).not.toContain('test-key');
  });
});
