/** `KeyVault` in memory. */
import { KeyVaultError } from '../../src/domain/errors';
import type { KeyVault } from '../../src/ports/store';

export class FakeVault implements KeyVault {
  /** Saving and deleting fail from now on. */
  broken = false;

  constructor(public key: string | null = null) {}

  async get(): Promise<string | null> {
    return this.key;
  }

  async set(key: string): Promise<void> {
    if (this.broken) throw new KeyVaultError('secure storage: save failed');
    this.key = key.trim();
  }

  async clear(): Promise<void> {
    if (this.broken) throw new KeyVaultError('secure storage: delete failed');
    this.key = null;
  }
}
