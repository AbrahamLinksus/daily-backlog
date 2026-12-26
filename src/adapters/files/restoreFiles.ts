/** The files a restore uses: the one picked, and the safety copies (LLD §10.4, §10.5). */
import { Directory, File, Paths } from 'expo-file-system';

import { FilePickerError } from '../../domain/errors';
import type { FolderFile } from '../../ports/files';
import type { PickedFiles, SafetyCopies } from '../../ports/restore';
import { isCancelled } from './pickCancelled';

/** In the app's private folder. */
const COPIES = 'safety-copies';

/** Well above 5,000 tasks with the longest notes (LLD §3.5). */
export const MAX_BACKUP_BYTES = 64 * 1024 * 1024;

/** No `cause` and no message of the library's: either can hold an address. */
const pickerError = (error: unknown): FilePickerError =>
  new FilePickerError(
    error instanceof Error && 'code' in error && typeof error.code === 'string' ? error.code : '',
  );

/**
 * Any file, as downloads give it several types; `open` checks what is in it. The older form of the
 * call: the newer one answers "cancelled" to every failure.
 */
async function pickOne(): Promise<string | null> {
  try {
    const picked = await File.pickFileAsync(undefined, '*/*');
    return (Array.isArray(picked) ? picked[0]?.uri : picked.uri) ?? null;
  } catch (error) {
    if (isCancelled(error)) return null;
    throw pickerError(error);
  }
}

export class ExpoPickedFiles implements PickedFiles {
  private picking: Promise<string | null> | null = null;

  /**
   * A second call while the picker is open gets the same answer: the library keeps one callback, so
   * a second launch would leave the first waiting for ever.
   */
  pick(): Promise<string | null> {
    this.picking ??= pickOne().finally(() => {
      this.picking = null;
    });
    return this.picking;
  }

  /** Refused by size before it is read: a video picked by mistake would fill the memory. */
  async read(uri: string): Promise<string> {
    const file = new File(uri);
    if (file.size > MAX_BACKUP_BYTES) throw new Error('file too large');
    return file.text();
  }
}

const copyFile = (file: File): FolderFile => ({
  name: file.name,
  read: () => file.text(),
  async write(text) {
    await file.write(text);
  },
  async remove() {
    file.delete();
  },
});

export class ExpoSafetyCopies implements SafetyCopies {
  async files(): Promise<FolderFile[]> {
    const folder = new Directory(Paths.document, COPIES);
    if (!folder.exists) return [];
    return folder
      .list()
      .filter((item) => item instanceof File)
      .map(copyFile);
  }

  async create(name: string): Promise<FolderFile> {
    const folder = new Directory(Paths.document, COPIES);
    folder.create({ intermediates: true, idempotent: true });
    const file = new File(folder, name);
    // Throws for a taken name, so no earlier copy is written over.
    file.create();
    return copyFile(file);
  }
}
