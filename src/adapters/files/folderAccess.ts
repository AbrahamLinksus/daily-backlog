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
import { isCancelled } from './pickCancelled';

export class ExpoFolderAccess implements FolderAccess {
  /** The folders chosen so far. */
  private choices = 0;

  constructor(private readonly native: NativeFolderApi) {}

  /** Android keeps the grant for the folder, so no permission is asked for. */
  async pick(): Promise<string | null> {
    const folder = await this.launch();
    if (folder === null) return null;
    const choice = (this.choices += 1);
    const usable = await this.usable(folder);
    // A newer folder was chosen during a slow check: this one must not replace it.
    if (choice !== this.choices) return null;
    if (!usable) throw new FolderNotSupportedError();
    return folder;
  }

  /** Android's picker alone; null if the owner closes it. */
  protected async launch(): Promise<string | null> {
    try {
      return (await Directory.pickDirectoryAsync()).uri;
    } catch (error) {
      if (isCancelled(error)) return null;
      throw error;
    }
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
