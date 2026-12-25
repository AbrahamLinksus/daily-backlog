/** The files the app itself reads and picks. */
import type { Sound } from '../domain/character';

export interface SoundFiles {
  /** Null if the owner picks nothing. */
  pick(): Promise<string | null>;
  /** The folder, under the app's private folder, that holds a pack's sounds. */
  folder(packId: string): string;
  /** The newest sound of the pack, or null. */
  newest(packId: string): Sound | null;
  /** Deletes every sound of the pack but `keep`. */
  removeOthers(packId: string, keep: string): void;
}

/** The pack folders, `packs/<packId>`, under the app's private folder. */
export interface PackFiles {
  /** The address of the file, or null if it is missing or empty. */
  uri(path: string): string | null;
  /** The ids that have a folder. */
  folders(): string[];
  /** Deletes the folder and all in it. Does nothing if there is none. */
  removeFolder(packId: string): void;
}
