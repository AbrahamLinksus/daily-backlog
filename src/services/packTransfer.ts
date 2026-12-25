/** Packs coming in from a file or with the app, and going out to a file (LLD §8.2, §8.5). */
import { NothingToSaveError } from '../domain/errors';
import {
  CREW_PACK_ID,
  CREW_SUMMARY,
  filesOf,
  freeName,
  packFileName,
  summaryOf,
  type Pack,
  type PackOrigin,
  type PackSummary,
} from '../domain/packs';
import type { PackFiles } from '../ports/files';
import type { Logger } from '../ports/logger';
import type { IdPort, ImportedPack, PictureTools } from '../ports/native';
import type { PackStore, PackTx } from '../ports/packs';
import { errorCode } from './errorCode';
import type { PackFolders } from './packFolders';

export interface PackTransferDeps {
  packs: PackStore;
  files: Pick<PackFiles, 'uri'>;
  pictures: Pick<PictureTools, 'importPack' | 'exportPack'>;
  ids: IdPort;
  folders: PackFolders;
  logger: Pick<Logger, 'log'>;
}

export class PackTransfer {
  constructor(private readonly d: PackTransferDeps) {}

  /**
   * Adds and chooses the pack of a chosen file; `chosen` is told as the choice is written. A
   * failure leaves nothing behind.
   */
  async importFile(
    uri: string,
    chosen: () => void,
  ): Promise<{ pack: PackSummary; soundsDropped: number }> {
    const id = this.d.ids.newId();
    const added = await this.d.folders.hold(id, async () => {
      const imported = await this.d.pictures.importPack(uri, `packs/${id}`);
      try {
        const pack = await this.d.packs.mutate(async (tx) => {
          const stored = await this.insert(tx, id, 'imported', imported);
          await tx.select(id);
          chosen();
          return stored;
        });
        return { pack: summaryOf(pack), soundsDropped: imported.soundsDropped };
      } catch (error) {
        await this.d.folders.discardImport(id);
        throw error;
      }
    });
    await this.d.folders.announce();
    return added;
  }

  /**
   * Saves the pack that `read` gives and returns the file's name. A folder that hangs leaves this
   * waiting, and nothing else: the screen sets the time limit (`withLimit`).
   */
  saveFile(packId: string, read: () => Promise<Pack>, folderUri: string): Promise<string> {
    return this.d.folders.holdForSave(packId, async () => {
      const pack = await read();
      if (filesOf(pack).length === 0) throw new NothingToSaveError();
      const fileName = packFileName(pack.name);
      try {
        await this.d.pictures.exportPack(pack, folderUri, fileName);
      } catch (error) {
        this.d.logger.log('pack.save_failed', { code: errorCode(error) });
        throw error;
      }
      return fileName;
    });
  }

  /** Adds each included pack that was never added before. What fails waits for the next start. */
  async addIncluded(names: string[]): Promise<void> {
    if (names.length === 0) return this.keepCrew();
    const seen = new Set(await this.d.packs.mutate((tx) => tx.seen()));
    let added = 0;
    for (const name of names.filter((n) => !seen.has(n))) {
      if (await this.includeOne(name)) added += 1;
    }
    if (added > 0) await this.d.folders.announce();
  }

  /** A build without packs: The Crew is the choice, also when an update brings a pack. */
  private keepCrew(): Promise<void> {
    return this.d.packs.mutate(async (tx) => {
      if (!(await tx.hasSelection())) await tx.select(CREW_PACK_ID);
    });
  }

  /** True if the pack was added. */
  private includeOne(assetName: string): Promise<boolean> {
    const id = this.d.ids.newId();
    return this.d.folders.hold(id, async () => {
      try {
        const imported = await this.d.pictures.importPack(assetName, `packs/${id}`);
        if (imported.soundsDropped > 0) {
          this.d.logger.log('pack.sounds_dropped', { count: imported.soundsDropped });
        }
        if (await this.include(id, assetName, imported)) return true;
        this.d.folders.removeFolder(id);
      } catch (error) {
        // The folder stays: a save can fail after its commit. A failed import leaves none, and
        // the next start's clean-up removes any other with the rows in view.
        this.d.logger.log('pack.include_failed', { code: errorCode(error) });
      }
      return false;
    });
  }

  /**
   * The rows, the mark and the first selection in one transaction. False if another start has
   * added this pack, or removed its files, in the meantime.
   */
  private include(id: string, assetName: string, imported: ImportedPack): Promise<boolean> {
    return this.d.packs.mutate(async (tx) => {
      if ((await tx.seen()).includes(assetName)) return false;
      const first = !(await tx.hasSelection());
      try {
        await this.insert(tx, id, 'included', imported);
      } catch (error) {
        if (!(error instanceof MissingFilesError)) throw error;
        this.d.logger.log('pack.files_missing');
        return false;
      }
      await tx.markSeen(assetName);
      if (first) await tx.select(id);
      return true;
    });
  }

  /** The row of an imported pack, under a free name. */
  private async insert(
    tx: PackTx,
    id: string,
    origin: PackOrigin,
    imported: ImportedPack,
  ): Promise<Pack> {
    const taken = [CREW_SUMMARY, ...(await tx.packs())].map((pack) => pack.name);
    const { pictures, sounds } = imported;
    const name = freeName(imported.name, taken);
    const pack: Pack = { id, name, origin, pictures, sounds };
    if (filesOf(pack).some((path) => this.d.files.uri(path) === null)) {
      throw new MissingFilesError();
    }
    await tx.insert(pack);
    return pack;
  }
}

/** A stored file is gone before its row could be written: another start removed it. */
class MissingFilesError extends Error {
  override name = 'MissingFilesError';
}
