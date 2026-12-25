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
  /** One line per load, so per publish: an unreadable pack must not fill the log. */
  private soundFailureLogged = false;

  constructor(private readonly d: PackReaderDeps) {}

  async load(): Promise<void> {
    const turn = (this.asked += 1);
    this.soundFailureLogged = false;
    const packs = await this.d.packs.all();
    if (turn < this.held) return;
    this.held = turn;
    this.loaded = new Map(packs.map((pack) => [pack.id, pack]));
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

  /** Counts as the newest answer, so that a read still running cannot bring the pack back. */
  forget(packId: string): void {
    this.held = this.asked += 1;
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

  /** Null is the phone's default sound. */
  soundFor(packId: string, state: CharacterState): Sound | null {
    try {
      const pack = this.loaded.get(packId);
      return soundOf(packId, pack, state, (path) => this.d.files.uri(path));
    } catch (error) {
      this.logSoundFailure(error);
      return null;
    }
  }

  private logSoundFailure(error: unknown): void {
    if (this.soundFailureLogged) return;
    this.soundFailureLogged = true;
    this.d.logger.log('sound.unreadable', { code: errorCode(error) });
  }
}
