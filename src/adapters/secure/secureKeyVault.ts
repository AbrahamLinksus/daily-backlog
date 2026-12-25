/** The Notion key in the phone's secure storage, its only home (LLD §3.1, §5.5). */
import { deleteItemAsync, getItemAsync, setItemAsync } from 'expo-secure-store';

import { KeyVaultError } from '../../domain/errors';
import type { KeyVault } from '../../ports/store';

const ITEM = 'notion_key';

/** The platform's error is dropped: it must never carry the key further. */
async function guarded<T>(what: string, work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch {
    throw new KeyVaultError(`secure storage: ${what} failed`);
  }
}

export class SecureKeyVault implements KeyVault {
  get(): Promise<string | null> {
    return guarded('read', () => getItemAsync(ITEM));
  }

  /** A pasted key often ends in a space or a line break. */
  set(key: string): Promise<void> {
    const saved = key.trim();
    return guarded('save', async () => {
      await setItemAsync(ITEM, saved);
      // Expo does not report a failed write, so the key is read back.
      if ((await getItemAsync(ITEM)) !== saved) throw new Error('not saved');
    });
  }

  clear(): Promise<void> {
    return guarded('delete', () => deleteItemAsync(ITEM));
  }
}
