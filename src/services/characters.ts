/** Every pack: adding, choosing and removing (LLD §8). `PackReader` reads them. */
import type { Sound } from '../domain/character';
import {
  CREW_PACK_ID,
  CREW_SUMMARY,
  filesOf,
  freeName,
  M1_SOUND_PACK_ID,
  type Art,
  type Pack,
  type PackSummary,
} from '../domain/packs';
import type { CharacterState } from '../domain/task';
import type { PackFiles } from '../ports/files';
import type { Logger } from '../ports/logger';
import type { IdPort, ImportedPack, PictureTools } from '../ports/native';
import type { PackStore } from '../ports/packs';
import type { TaskStore } from '../ports/store';
import { errorCode } from './errorCode';
import type { PackReader } from './packReader';
import type { Publisher } from './publisher';

interface CharactersDeps {
  reader: PackReader;
  packs: PackStore;
  files: PackFiles;
  pictures: Pick<PictureTools, 'importPack' | 'includedPacks'>;
  store: TaskStore;
  publisher: Pick<Publisher, 'publish'>;
  ids: IdPort;
  logger: Pick<Logger, 'log'>;
}

export class Characters {
  private last: Promise<unknown> = Promise.resolve();
  private selections = 0;

  constructor(private readonly d: CharactersDeps) {}

  /** The Crew first. */
  async list(): Promise<PackSummary[]> {
    await this.d.reader.load();
    return [CREW_SUMMARY, ...this.d.reader.summaries()];
  }

  /** The Crew until the packs are loaded, by the start or `list`. */
  artFor(packId: string, state: CharacterState): Art {
    return this.d.reader.artFor(packId, state);
  }

  /** Null is the phone's default sound. */
  soundFor(packId: string, state: CharacterState): Sound | null {
    return this.d.reader.soundFor(packId, state);
  }

  /** A pack that is not there selects The Crew. A call that a later one overtook saves nothing. */
  async select(packId: string): Promise<void> {
    const turn = (this.selections += 1);
    // The Crew needs no pack rows, so it can be chosen even when they cannot be read.
    if (packId !== CREW_PACK_ID) await this.d.reader.load();
    const id = this.d.reader.has(packId) ? packId : CREW_PACK_ID;
    await this.d.store.mutate(async (tx) => {
      if (turn === this.selections) await tx.setSetting('selectedPackId', id);
    });
    await this.d.publisher.publish();
  }

  /**
   * The Crew is chosen first and the folder goes last, so that a cut in between leaves nothing
   * that names a missing pack. An included pack stays marked as seen.
   */
  async remove(packId: string): Promise<void> {
    if (packId === CREW_PACK_ID) return;
    await this.d.store.mutate(async (tx) => {
      if ((await tx.getSetting('selectedPackId')) !== packId) return;
      await tx.setSetting('selectedPackId', CREW_PACK_ID);
    });
    const removed = await this.d.packs.mutate((tx) => tx.remove(packId));
    if (!removed) return;
    this.d.reader.forget(packId);
    await this.d.publisher.publish();
    this.removeFolder(packId);
  }

  /**
   * Run at each start. Removes what a cut-off import left, then adds each included pack that was
   * never added before. Never rejects: what fails is logged and tried again at the next start.
   */
  addIncluded(): Promise<void> {
    return this.exclusive(async () => {
      try {
        await this.d.reader.load();
        // Asked first: it shares the thread of the imports, so one still running ends first.
        const names = await this.d.pictures.includedPacks();
        await this.removeLeftovers();
        await this.importNew(names);
      } catch (error) {
        this.d.logger.log('pack.start_failed', { code: errorCode(error) });
      }
    });
  }

  /** One at a time: a folder without a row is then never one that is still being filled. */
  private exclusive<T>(job: () => Promise<T>): Promise<T> {
    const result = this.last.then(job);
    this.last = result.catch(() => undefined);
    return result;
  }

  /** Inside a transaction, so that no row can be added between reading them and deleting. */
  private removeLeftovers(): Promise<void> {
    return this.d.packs.mutate(async (tx) => {
      const rows = (await tx.packs()).map((pack) => pack.id);
      const used = new Set([M1_SOUND_PACK_ID, ...rows]);
      for (const id of this.d.files.folders()) {
        if (!used.has(id)) this.removeFolder(id);
      }
    });
  }

  /** A folder that cannot be deleted is tried again at the next start. */
  private removeFolder(packId: string): void {
    try {
      this.d.files.removeFolder(packId);
    } catch (error) {
      this.d.logger.log('pack.cleanup_failed', { code: errorCode(error) });
    }
  }

  private async importNew(names: string[]): Promise<void> {
    if (names.length === 0) return this.keepCrew();
    const seen = new Set(await this.d.packs.mutate((tx) => tx.seen()));
    let added = 0;
    for (const name of names.filter((n) => !seen.has(n))) {
      if (await this.importOne(name)) added += 1;
    }
    if (added > 0) await this.announce();
  }

  /** A build without packs: The Crew is the choice, also when an update brings a pack. */
  private keepCrew(): Promise<void> {
    return this.d.packs.mutate(async (tx) => {
      if (!(await tx.hasSelection())) await tx.select(CREW_PACK_ID);
    });
  }

  /** True if the pack was added. */
  private async importOne(assetName: string): Promise<boolean> {
    const id = this.d.ids.newId();
    try {
      const imported = await this.d.pictures.importPack(assetName, `packs/${id}`);
      if (imported.soundsDropped > 0) {
        this.d.logger.log('pack.sounds_dropped', { count: imported.soundsDropped });
      }
      if (await this.save(id, assetName, imported)) return true;
      this.removeFolder(id);
    } catch (error) {
      // The folder stays: a save can fail after its commit. A failed import leaves none, and
      // the next start's clean-up removes any other with the rows in view.
      this.d.logger.log('pack.include_failed', { code: errorCode(error) });
    }
    return false;
  }

  /**
   * The rows, the mark and the first selection in one transaction. False if another start has
   * added this pack, or removed its files, in the meantime.
   */
  private save(id: string, assetName: string, imported: ImportedPack): Promise<boolean> {
    return this.d.packs.mutate(async (tx) => {
      const seen = await tx.seen();
      if (seen.includes(assetName)) return false;
      const others = await tx.packs();
      const names = [CREW_SUMMARY.name, ...others.map((p) => p.name)];
      const { pictures, sounds } = imported;
      const name = freeName(imported.name, names);
      const pack: Pack = { id, name, origin: 'included', pictures, sounds };
      if (filesOf(pack).some((path) => this.d.files.uri(path) === null)) {
        this.d.logger.log('pack.files_missing');
        return false;
      }
      const first = !(await tx.hasSelection());
      await tx.insert(pack);
      await tx.markSeen(assetName);
      if (first) await tx.select(id);
      return true;
    });
  }

  /** The empty change tells the screens; the publish tells the widget and notifications. */
  private async announce(): Promise<void> {
    await this.d.reader.load();
    await this.d.store.mutate(async () => undefined);
    await this.d.publisher.publish();
  }
}
