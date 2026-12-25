/** The pack tables of the local store (LLD §3.3). */
import type { Pack } from '../domain/packs';

export interface PackTx {
  packs(): Promise<Pack[]>;
  /** Adds the pack with its pictures and sounds. Its id and name must be free. */
  insert(pack: Pack): Promise<void>;
  /**
   * Writes the name, pictures and sounds of the pack with this id, which keeps its place in the
   * list. The pack must be there.
   */
  update(pack: Pack): Promise<void>;
  /** Removes the pack with its pictures and sounds; false if there was none. */
  remove(id: string): Promise<boolean>;
  /** The names in `included_seen`. */
  seen(): Promise<string[]>;
  markSeen(assetName: string): Promise<void>;
  /** False until a pack, or The Crew, has been selected: the setting then has no row. */
  hasSelection(): Promise<boolean>;
  isSelected(packId: string): Promise<boolean>;
  /** Writes the `selectedPackId` setting, in the same transaction as the rows. */
  select(packId: string): Promise<void>;
}

export interface PackStore {
  /** In the order they were added. */
  all(): Promise<Pack[]>;
  /** One exclusive transaction. Listeners of the task store are not told. */
  mutate<T>(work: (tx: PackTx) => Promise<T>): Promise<T>;
}
