/**
 * Changes to one pack (LLD §8.5, §8.7). A new picture or sound is stored first, then the row
 * changes, then the old files go. Each row change reads and writes in one transaction, so two
 * actions on a pack do not lose one another, and none waits for another's file.
 */
import type { SoundProblem } from '../domain/character';
import { PackFullError, PackUnchangeableError, SoundRejectedError } from '../domain/errors';
import {
  CREW_SUMMARY,
  freeName,
  PACK_BYTES_LIMIT,
  packFileBytes,
  type Pack,
} from '../domain/packs';
import type { CharacterState } from '../domain/task';
import { packText } from '../domain/textPacks';
import type { PackFiles } from '../ports/files';
import type { IdPort, PictureTools, SoundTools } from '../ports/native';
import type { PackStore } from '../ports/packs';
import type { PackFolders } from './packFolders';

export interface PackEditorDeps {
  packs: PackStore;
  files: Pick<PackFiles, 'size'>;
  pictures: Pick<PictureTools, 'save'>;
  sounds: Pick<SoundTools, 'save'>;
  ids: IdPort;
  folders: PackFolders;
}

/** The changed pack, or null if there is nothing to change. */
type Edit = (pack: Pack) => Pack | null;

export class PackEditor {
  constructor(private readonly d: PackEditorDeps) {}

  /** An empty pack, chosen at once so that its editor shows. Returns its id. */
  async make(chosen: () => void): Promise<string> {
    const id = this.d.ids.newId();
    await this.d.packs.mutate(async (tx) => {
      const taken = [CREW_SUMMARY, ...(await tx.packs())].map((pack) => pack.name);
      const name = freeName(packText.newName, taken);
      await tx.insert({ id, name, origin: 'made', pictures: {}, sounds: {} });
      await tx.select(id);
      chosen();
    });
    await this.d.folders.announce();
    return id;
  }

  /** A blank name keeps the old one. */
  rename(id: string, name: string): Promise<void> {
    const wanted = name.trim();
    return this.edit(id, (pack, others) => {
      if (wanted === '') return null;
      return { ...pack, name: freeName(wanted, others) };
    });
  }

  async setPicture(id: string, state: CharacterState, uri: string): Promise<void> {
    await this.existing(id);
    await this.d.folders.hold(id, async () => {
      // A new name every time: the old picture stays as it is until the row has changed.
      const name = `${state}-${this.d.ids.newId()}`;
      const saved = await this.d.pictures.save(uri, `packs/${id}`, name);
      const picture = { ...saved, mirror: false };
      await this.keep(id, [saved.file, saved.stillFile], new PackFullError(), (pack) => ({
        ...pack,
        pictures: { ...pack.pictures, [state]: picture },
      }));
    });
    await this.d.folders.announce();
  }

  mirror(id: string, state: CharacterState): Promise<void> {
    return this.edit(id, (pack) => {
      const picture = pack.pictures[state];
      if (!picture) return null;
      const flipped = { ...picture, mirror: !picture.mirror };
      return { ...pack, pictures: { ...pack.pictures, [state]: flipped } };
    });
  }

  /** Adds or replaces. */
  async setSound(id: string, state: CharacterState, uri: string): Promise<void> {
    await this.existing(id);
    await this.d.folders.hold(id, async () => {
      const saved = await this.d.sounds.save(uri, `packs/${id}/sounds`);
      if ('problem' in saved) throw rejected(saved.problem);
      await this.keep(id, [saved.file], rejected('pack_full'), (pack) => ({
        ...pack,
        sounds: { ...pack.sounds, [state]: saved },
      }));
    });
    await this.d.folders.announce();
  }

  removeSound(id: string, state: CharacterState): Promise<void> {
    return this.edit(id, (pack) => {
      if (!pack.sounds[state]) return null;
      const sounds = { ...pack.sounds };
      delete sounds[state];
      return { ...pack, sounds };
    });
  }

  /**
   * The pack as stored. The Crew has no row, so it is refused like a pack that is gone. Read in a
   * transaction, queued at once: a delete asked afterwards cannot take rows from under it.
   */
  async existing(id: string): Promise<Pack> {
    const pack = await this.d.packs.mutate(async (tx) =>
      (await tx.packs()).find((p) => p.id === id),
    );
    if (!pack) throw new PackUnchangeableError();
    return pack;
  }

  /** A change that stores no file. */
  private async edit(id: string, change: (pack: Pack, others: string[]) => Pack | null) {
    if (await this.write(id, change)) await this.d.folders.announce();
  }

  /**
   * The row for files just stored. If it cannot be written, they go. So they do if the pack would
   * be over its limit and larger than before: one over it already still takes a smaller one.
   */
  private async keep(id: string, stored: string[], full: Error, change: Edit): Promise<void> {
    try {
      await this.write(id, (pack) => {
        const next = change(pack);
        if (next && this.grownTooLarge(pack, next)) throw full;
        return next;
      });
    } catch (error) {
      await this.d.folders.discard(id, stored);
      throw error;
    }
  }

  private grownTooLarge(before: Pack, after: Pack): boolean {
    const size = (path: string) => this.d.files.size(path);
    const bytes = packFileBytes(after, size);
    return bytes > PACK_BYTES_LIMIT && bytes > packFileBytes(before, size);
  }

  /** Read, change and write in one transaction. False if there was nothing to change. */
  private write(
    id: string,
    change: (pack: Pack, others: string[]) => Pack | null,
  ): Promise<boolean> {
    return this.d.packs.mutate(async (tx) => {
      const all = await tx.packs();
      const pack = all.find((p) => p.id === id);
      if (!pack) throw new PackUnchangeableError();
      const others = [CREW_SUMMARY, ...all.filter((p) => p.id !== id)].map((p) => p.name);
      const next = change(pack, others);
      if (!next) return false;
      this.d.folders.changed(id);
      await tx.update(next);
      return true;
    });
  }
}

const rejected = (problem: SoundProblem) => new SoundRejectedError(problem);
