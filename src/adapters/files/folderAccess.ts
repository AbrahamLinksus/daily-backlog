/** The backup folder the owner picks, through Android's Storage Access Framework (LLD §10). */
import { Directory, File, FileMode } from 'expo-file-system';

import { FolderNotSupportedError } from '../../domain/errors';
import type { FolderAccess, FolderFile } from '../../ports/files';

/**
 * Only the phone's own storage and cards write the file's name into its address. Elsewhere a name
 * cannot be known for sure, so such a folder is refused rather than guessed at before deleting.
 */
const STORAGE = 'content://com.android.externalstorage.documents/';

/** The end of the document id: `primary:Backups/name`, or `1A2B-3C4D:name` in a root. */
function nameOf(uri: string): string {
  const id = decodeURIComponent(uri.split('/').at(-1) ?? '');
  const slash = id.lastIndexOf('/');
  return id.slice((slash < 0 ? id.indexOf(':') : slash) + 1);
}

/** The library's code is made from a class name, which `consumer-rules.pro` keeps from R8. */
const isCancelled = (error: unknown): boolean =>
  error instanceof Error &&
  (('code' in error && error.code === 'ERR_PICKER_CANCELLED') ||
    error.message.includes('file picker was cancelled'));

function supported(folder: string): string {
  if (!folder.startsWith(STORAGE)) throw new FolderNotSupportedError();
  return folder;
}

function reach(folder: string): Directory {
  const directory = new Directory(supported(folder));
  // A folder that is gone lists as empty, so it is asked for first.
  if (!directory.exists) throw new Error('folder not found');
  return directory;
}

const folderFile = (file: File, name: string): FolderFile => ({
  name,
  read: () => file.text(),
  async write(text) {
    // Truncated: a plain write can leave the end of a longer file behind.
    const handle = file.open(FileMode.Truncate);
    try {
      await handle.writeBytes(new TextEncoder().encode(text));
    } finally {
      handle.close();
    }
  },
  async remove() {
    file.delete();
  },
});

export class ExpoFolderAccess implements FolderAccess {
  /** Android keeps the grant for the folder, so no permission is asked for. */
  async pick(): Promise<string | null> {
    try {
      return supported((await Directory.pickDirectoryAsync()).uri);
    } catch (error) {
      if (isCancelled(error)) return null;
      throw error;
    }
  }

  /** Folders in the folder are left out. */
  async files(folder: string): Promise<FolderFile[]> {
    return reach(folder)
      .list()
      .filter((item) => item instanceof File)
      .map((file) => folderFile(file, nameOf(file.uri)));
  }

  async create(folder: string, name: string): Promise<FolderFile> {
    const file = reach(folder).createFile(name, 'application/json');
    if (nameOf(file.uri) === name) return folderFile(file, name);
    // Android added ' (1)' to a taken name. This call made that file, so it goes while empty.
    if (file.size === 0) file.delete();
    throw new Error('file not made');
  }
}
