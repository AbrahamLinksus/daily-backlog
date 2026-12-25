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
