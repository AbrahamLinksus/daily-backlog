/** What the stored packs show and sound like (LLD §8). It only reads. */
import type { Sound } from '../domain/character';
import { artOf, soundOf, summaryOf, type Art, type Pack, type PackSummary } from '../domain/packs';
import type { CharacterState } from '../domain/task';
import type { PackFiles } from '../ports/files';
import type { Logger } from '../ports/logger';
import type { PackStore } from '../ports/packs';
import { errorCode } from './errorCode';

interface PackReaderDeps {
  packs: Pick<PackStore, 'all'>;
  files: Pick<PackFiles, 'uri'>;
  logger: Pick<Logger, 'log'>;
}

export class PackReader {
  /** What `artFor` and `soundFor` answer from, so that they need not wait. */
  private loaded = new Map<string, Pack>();
  /** Reads started, and the latest one whose rows are held: an older answer never replaces them. */
  private asked = 0;
  private held = 0;
  /** Removed packs: a read still running may bring their rows. Ids are never used again. */
  private readonly gone = new Set<string>();
  /** One line per kind and load, so per publish: an unreadable pack must not fill the log. */
  private readonly failuresLogged = new Set<string>();

  constructor(private readonly d: PackReaderDeps) {}

  async load(): Promise<void> {
    const turn = (this.asked += 1);
    this.failuresLogged.clear();
    const packs = await this.d.packs.all();
    if (turn < this.held) return;
    this.held = turn;
    const there = packs.filter((pack) => !this.gone.has(pack.id));
    this.loaded = new Map(there.map((pack) => [pack.id, pack]));
  }

  /** `load` that never rejects: after a failure the answers are those of the last good read. */
  async tryLoad(): Promise<void> {
    try {
      await this.load();
    } catch (error) {
      this.d.logger.log('pack.load_failed', { code: errorCode(error) });
    }
  }

  /** The stored packs, without The Crew. */
  summaries(): PackSummary[] {
    return [...this.loaded.values()].map(summaryOf);
  }

  has(packId: string): boolean {
    return this.loaded.has(packId);
  }

  /** For good: a read still running cannot bring the pack back. */
  forget(packId: string): void {
    this.gone.add(packId);
    this.loaded.delete(packId);
  }

  /** The Crew until the packs are loaded. */
  artFor(packId: string, state: CharacterState): Art {
    try {
      return artOf(this.loaded.get(packId), state, (path) => this.d.files.uri(path));
    } catch (error) {
      this.d.logger.log('pack.unreadable', { code: errorCode(error) });
      return { kind: 'crew', name: state };
    }
  }

  /**
   * The still picture for the widget and notifications, as a path in the app's private folder.
   * Null wherever `artFor` gives The Crew. Never throws.
   */
  stillFor(packId: string, state: CharacterState): { file: string; mirror: boolean } | null {
    try {
      const pack = this.loaded.get(packId);
      const art = artOf(pack, state, (path) => this.d.files.uri(path));
      const file = pack?.pictures[state]?.stillFile;
      return art.kind === 'file' && file !== undefined ? { file, mirror: art.mirror } : null;
    } catch (error) {
      this.logOnce('pack.unreadable', error);
      return null;
    }
  }

  /** Null is the phone's default sound. */
  soundFor(packId: string, state: CharacterState): Sound | null {
    try {
      const pack = this.loaded.get(packId);
      return soundOf(packId, pack, state, (path) => this.d.files.uri(path));
    } catch (error) {
      this.logOnce('sound.unreadable', error);
      return null;
    }
  }

  private logOnce(event: string, error: unknown): void {
    if (this.failuresLogged.has(event)) return;
    this.failuresLogged.add(event);
    this.d.logger.log(event, { code: errorCode(error) });
  }
}
