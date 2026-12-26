/** Every pack: adding, choosing and removing (LLD §8). `PackReader` reads them. */
import type { Sound } from '../domain/character';
import {
  CREW_PACK_ID,
  CREW_SUMMARY,
  M1_SOUND_PACK_ID,
  type Art,
  type PackSummary,
} from '../domain/packs';
import type { CharacterState } from '../domain/task';
import type { PackFiles } from '../ports/files';
import type { Logger } from '../ports/logger';
import type { IdPort, PictureReport, PictureTools, SoundTools } from '../ports/native';
import type { PackStore } from '../ports/packs';
import type { TaskStore } from '../ports/store';
import { errorCode } from './errorCode';
import { PackEditor } from './packEditor';
import { PackFolders } from './packFolders';
import type { PackReader } from './packReader';
import { PackTransfer } from './packTransfer';
import type { Publisher } from './publisher';

interface CharactersDeps {
  reader: PackReader;
  packs: PackStore;
  files: PackFiles;
  pictures: PictureTools;
  sounds: SoundTools;
  store: TaskStore;
  publisher: Pick<Publisher, 'publish' | 'publishChecked'>;
  ids: IdPort;
  logger: Pick<Logger, 'log'>;
}

export class Characters {
  private last: Promise<unknown> = Promise.resolve();
  /** Each choice takes a turn: `select` when called, `make` and `importFile` likewise. */
  private turns = 0;
  private lastSelect = 0;
  /** The turn of the latest new pack that chose itself. */
  private chosen = 0;
  /** Removed packs, which a `select` that read them earlier must not choose. */
  private readonly removed = new Set<string>();
  private plays = 0;
  /** The pack and state played last, until a stop: playing it again stops it (LLD §8.7). */
  private previewed: string | null = null;
  private readonly folders: PackFolders;
  private readonly editor: PackEditor;
  private readonly transfer: PackTransfer;

  constructor(private readonly d: CharactersDeps) {
    this.folders = new PackFolders(d);
    this.editor = new PackEditor({ ...d, folders: this.folders });
    this.transfer = new PackTransfer({ ...d, folders: this.folders });
  }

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
    const turn = (this.turns += 1);
    this.lastSelect = turn;
    // The Crew needs no pack rows, so it can be chosen even when they cannot be read.
    if (packId !== CREW_PACK_ID) await this.d.reader.load();
    const id = this.d.reader.has(packId) ? packId : CREW_PACK_ID;
    await this.d.store.mutate(async (tx) => {
      if (turn !== this.lastSelect || turn < this.chosen) return;
      await tx.setSetting('selectedPackId', this.removed.has(id) ? CREW_PACK_ID : id);
    });
    await this.d.publisher.publish();
  }

  /** Returns the new pack's id. */
  make(): Promise<string> {
    return this.editor.make(this.choosing());
  }

  rename(id: string, name: string): Promise<void> {
    return this.editor.rename(id, name);
  }

  importFile(uri: string): Promise<{ pack: PackSummary; soundsDropped: number }> {
    return this.transfer.importFile(uri, this.choosing());
  }

  /** Returns the file's name. A folder that hangs leaves it waiting: see `saveFile`. */
  exportFile(id: string, folderUri: string): Promise<string> {
    return this.transfer.saveFile(id, () => this.editor.existing(id), folderUri);
  }

  checkPicture(uri: string): Promise<PictureReport> {
    return this.d.pictures.inspect(uri);
  }

  setPicture(id: string, state: CharacterState, uri: string): Promise<void> {
    return this.editor.setPicture(id, state, uri);
  }

  mirror(id: string, state: CharacterState): Promise<void> {
    return this.editor.mirror(id, state);
  }

  /** Adds or replaces. Rejects with `SoundRejectedError`, and the old sound stays. */
  setSound(id: string, state: CharacterState, uri: string): Promise<void> {
    return this.editor.setSound(id, state, uri);
  }

  removeSound(id: string, state: CharacterState): Promise<void> {
    return this.editor.removeSound(id, state);
  }

  /**
   * A second play of a sound still heard stops it. A state without a sound plays nothing, and so
   * does a call that a stop or a play overtook.
   */
  async playSound(id: string, state: CharacterState): Promise<{ muted: boolean }> {
    const turn = (this.plays += 1);
    const key = `${id}/${state}`;
    const again = key === this.previewed;
    this.previewed = null;
    if (again && (await this.d.sounds.stop())) return { muted: false };
    if (id !== CREW_PACK_ID) await this.d.reader.load();
    if (turn !== this.plays) return { muted: false };
    const sound = this.d.reader.soundFor(id, state);
    if (!sound) return { muted: false };
    this.previewed = key;
    return this.d.sounds.play(sound);
  }

  async stopSound(): Promise<void> {
    this.plays += 1;
    this.previewed = null;
    await this.d.sounds.stop();
  }

  /**
   * The choice and the rows go in one transaction, and the folder goes last: a cut in between
   * leaves only a folder without a row. An included pack stays marked as seen.
   */
  async remove(packId: string): Promise<void> {
    if (packId === CREW_PACK_ID) return;
    const removed = await this.d.packs.mutate(async (tx) => {
      if (await tx.isSelected(packId)) await tx.select(CREW_PACK_ID);
      const found = await tx.remove(packId);
      this.removed.add(packId);
      return found;
    });
    this.d.reader.forget(packId);
    await this.folders.announce();
    if (removed) this.folders.removeFolder(packId);
  }

  /**
   * Run at each start. Removes what a cut-off import or change left, then adds each included pack
   * that was never added before. Never rejects: what fails is logged and tried again at the next
   * start.
   */
  addIncluded(): Promise<void> {
    return this.exclusive(async () => {
      try {
        await this.d.reader.load();
        // Asked first: it shares the thread of the imports, so one still running ends first.
        const names = await this.d.pictures.includedPacks();
        await this.folders.removeLeftovers([M1_SOUND_PACK_ID]);
        await this.transfer.addIncluded(names);
        // Last: it waits for a publish, and no pack should wait for that.
        await this.folders.tidyAll();
      } catch (error) {
        this.d.logger.log('pack.start_failed', { code: errorCode(error) });
      }
    });
  }

  private choosing(): () => void {
    const turn = (this.turns += 1);
    return () => {
      this.chosen = Math.max(this.chosen, turn);
    };
  }

  /** One at a time, so that two starts do not import the same packs together. */
  private exclusive<T>(job: () => Promise<T>): Promise<T> {
    const result = this.last.then(job);
    this.last = result.catch(() => undefined);
    return result;
  }
}
