/** The backup folder the owner picks, through Android's Storage Access Framework (LLD §10). */
import { Directory, File, FileMode } from 'expo-file-system';

import type { FolderAccess } from '../../ports/files';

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

function reach(folder: string): Directory {
  if (!folder.startsWith(STORAGE)) throw new Error('folder not supported');
  const directory = new Directory(folder);
  // A folder that is gone lists as empty, so it is asked for first.
  if (!directory.exists) throw new Error('folder not found');
  return directory;
}

/** The files directly in the folder; folders are left out. */
const filesIn = (directory: Directory): File[] =>
  directory.list().filter((item) => item instanceof File);

const find = (directory: Directory, name: string): File | undefined =>
  filesIn(directory).find((file) => nameOf(file.uri) === name);

export class ExpoFolderAccess implements FolderAccess {
  /** Android keeps the grant for the folder, so no permission is asked for. */
  async pick(): Promise<string | null> {
    try {
      return (await Directory.pickDirectoryAsync()).uri;
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 'ERR_PICKER_CANCELLED') {
        return null;
      }
      throw error;
    }
  }

  async names(folder: string): Promise<string[]> {
    return filesIn(reach(folder)).map((file) => nameOf(file.uri));
  }

  async read(folder: string, name: string): Promise<string> {
    const file = find(reach(folder), name);
    if (!file) throw new Error('file not found');
    return file.text();
  }

  async write(folder: string, name: string, text: string): Promise<void> {
    const directory = reach(folder);
    const file = find(directory, name) ?? directory.createFile(name, 'application/json');
    // Android adds ' (1)' to a taken name. That file is not ours to fill or to remove.
    if (nameOf(file.uri) !== name) throw new Error('file not made');
    // Truncated: a plain write can leave the end of a longer file behind.
    const handle = file.open(FileMode.Truncate);
    try {
      await handle.writeBytes(new TextEncoder().encode(text));
    } finally {
      handle.close();
    }
  }

  async remove(folder: string, name: string): Promise<void> {
    find(reach(folder), name)?.delete();
  }
}
