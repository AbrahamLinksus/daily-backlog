/** The pack folders, `packs/<packId>`, under the app's private folder. */
export interface PackFiles {
  /** The address of the file, or null if it is missing or empty. */
  uri(path: string): string | null;
  /** The ids that have a folder. */
  folders(): string[];
  /** Deletes the folder and all in it. Does nothing if there is none. */
  removeFolder(packId: string): void;
  /** The pictures and sounds in the pack's folder. Half written and work files are not listed. */
  stored(packId: string): string[];
  /** Deletes one stored picture or sound. Does nothing for any other path, or if it is gone. */
  remove(path: string): void;
  /** In bytes; 0 if it is missing. */
  size(path: string): number;
}

/** A file directly in the backup folder. Its address stays with the adapter. */
export interface FolderFile {
  name: string;
  read(): Promise<string>;
  /** Replaces all of the file. It can fail and leave a part behind. */
  write(text: string): Promise<void>;
  /** Fails for a file from an incomplete listing. */
  remove(): Promise<void>;
}

/** What a folder lists. It can hold two files of one name. */
export interface FolderListing {
  files: FolderFile[];
  /** False if the folder may hold more files than these: it was still loading, or said it failed. */
  complete: boolean;
}

/** A folder the owner picked for backups (LLD §10). Folders in it are never listed or touched. */
export interface FolderAccess {
  /**
   * The address of the folder the owner picks; null if they close the picker. Throws
   * `FolderNotSupportedError` for a folder the app cannot save in.
   */
  pick(): Promise<string | null>;
  /** Fails if the folder cannot be reached, or does not answer in time (as every call here). */
  files(folder: string): Promise<FolderListing>;
  /** A new, empty file of exactly that name. Fails, and leaves nothing, if it cannot be made. */
  create(folder: string, name: string): Promise<FolderFile>;
}
