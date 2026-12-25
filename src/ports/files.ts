/** The pack folders, `packs/<packId>`, under the app's private folder. */
export interface PackFiles {
  /** The address of the file, or null if it is missing or empty. */
  uri(path: string): string | null;
  /** The ids that have a folder. */
  folders(): string[];
  /** Deletes the folder and all in it. Does nothing if there is none. */
  removeFolder(packId: string): void;
}

/**
 * A folder the owner picked for backups (LLD §10). Names are those of the files directly in it:
 * folders in it are not listed, read or removed.
 */
export interface FolderAccess {
  /** The address of the folder the owner picks; null if they close the picker. */
  pick(): Promise<string | null>;
  /** Fails if the folder cannot be reached. */
  names(folder: string): Promise<string[]>;
  read(folder: string, name: string): Promise<string>;
  /** Makes the file, or replaces all of it. It can fail and leave a part behind. */
  write(folder: string, name: string, text: string): Promise<void>;
  /** Does nothing if there is no such file. */
  remove(folder: string, name: string): Promise<void>;
}
