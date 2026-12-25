/** The pack folders, `packs/<packId>`, under the app's private folder. */
export interface PackFiles {
  /** The address of the file, or null if it is missing or empty. */
  uri(path: string): string | null;
  /** The ids that have a folder. */
  folders(): string[];
  /** Deletes the folder and all in it. Does nothing if there is none. */
  removeFolder(packId: string): void;
}
