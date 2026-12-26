/**
 * The backup folder the owner picks, through Android's Storage Access Framework (LLD §10). The
 * library only shows the picker, which keeps the grant; our module works with the files, as only
 * Android's own document columns give their names.
 */
import { Directory } from 'expo-file-system';

import { FolderNotSupportedError } from '../../domain/errors';
import type { FolderAccess, FolderFile, FolderListing } from '../../ports/files';
import type { NativeFolderApi } from '../native/nativeModule';
import {
  parseFileText,
  parseFolderCheck,
  parseFolderListing,
  parseMadeFile,
} from '../native/parse';

/** The library's code is made from a class name, which `consumer-rules.pro` keeps from R8. */
const isCancelled = (error: unknown): boolean =>
  error instanceof Error &&
  (('code' in error && error.code === 'ERR_PICKER_CANCELLED') ||
    error.message.includes('file picker was cancelled'));

export class ExpoFolderAccess implements FolderAccess {
  constructor(private readonly native: NativeFolderApi) {}

  /** Android keeps the grant for the folder, so no permission is asked for. */
  async pick(): Promise<string | null> {
    let folder: string;
    try {
      folder = (await Directory.pickDirectoryAsync()).uri;
    } catch (error) {
      if (isCancelled(error)) return null;
      throw error;
    }
    if (!(await this.usable(folder))) throw new FolderNotSupportedError();
    return folder;
  }

  async files(folder: string): Promise<FolderListing> {
    const { files, complete } = parseFolderListing(await this.native.listFolder(folder));
    const one = ({ uri, name }: { uri: string; name: string }) =>
      this.file(folder, { uri, name }, complete);
    return { complete, files: files.map(one) };
  }

  async create(folder: string, name: string): Promise<FolderFile> {
    const uri = parseMadeFile(await this.native.createFile(folder, name));
    return this.file(folder, { uri, name }, true);
  }

  /** A folder that fails or does not answer cannot be listed, so it is not usable either. */
  private async usable(folder: string): Promise<boolean> {
    try {
      return parseFolderCheck(await this.native.checkFolder(folder));
    } catch {
      return false;
    }
  }

  private file(
    folder: string,
    { uri, name }: { uri: string; name: string },
    removable: boolean,
  ): FolderFile {
    return {
      name,
      read: async () => parseFileText(await this.native.readFile(uri)),
      write: (text) => this.native.writeFile(uri, text),
      remove: async () => {
        if (!removable) throw new Error('listing incomplete');
        await this.native.deleteFile(folder, uri, name);
      },
    };
  }
}
