/** What the M1 proof screen does (LLD §15). Removed with that screen at M2. */
import { minutesAhead } from '../domain/dates';
import { soundProblemText } from '../domain/text';
import type { ClockPort } from '../ports/clock';
import type { SoundFiles } from '../ports/files';
import type { LogEntry, Logger } from '../ports/logger';
import type { IdPort, SoundTools } from '../ports/native';
import type { TaskStore } from '../ports/store';
import type { Publisher } from './publisher';

/** The one pack that holds the chosen file. */
export const PROOF_PACK_ID = '00000000-0000-4000-8000-0000000000f1';
const SAMPLE_TITLE = 'Water the plants';

interface ProofDeps {
  store: TaskStore;
  publisher: Publisher;
  clock: ClockPort;
  ids: IdPort;
  logger: Logger;
  soundTools: SoundTools;
  soundFiles: SoundFiles;
}

export class ProofSetup {
  constructor(private readonly d: ProofDeps) {}

  /** A real task with a reminder, so that all three buttons and the widget tick act on it. */
  async setReminder(minutes: number): Promise<void> {
    const now = this.d.clock.now();
    const id = this.d.ids.newId();
    await this.d.store.mutate((tx) =>
      tx.put({
        id,
        notionPageId: null,
        title: SAMPLE_TITLE,
        ...minutesAhead(now, minutes),
        deadline: null,
        done: false,
        doneOn: null,
        notes: '',
        source: 'App',
        plainLabels: false,
        labels: { done: '', snooze: '', tomorrow: '', pick: '' },
        createdAt: now.ms,
        changedAt: now.ms,
        snoozedUntil: null,
      }),
    );
    await this.d.publisher.publish();
  }

  async sound(): Promise<'crew' | 'file'> {
    return (await this.d.store.setting('selectedPackId')) === PROOF_PACK_ID ? 'file' : 'crew';
  }

  useCrewTone(): Promise<void> {
    return this.select('crew');
  }

  /**
   * Picks a file, or a replacement for it. The message says why a file was refused, and the old
   * sound then stays. Null on success or when nothing was picked.
   */
  async chooseSound(): Promise<string | null> {
    const uri = await this.d.soundFiles.pick();
    if (uri === null) return null;
    const saved = await this.d.soundTools.save(uri, this.d.soundFiles.folder(PROOF_PACK_ID));
    if ('problem' in saved) return soundProblemText[saved.problem];
    await this.select(PROOF_PACK_ID);
    // After the publish, so that Kotlin no longer names the old file (LLD §8.7). If that publish
    // failed it still does, and the phone's default plays until the next accepted one.
    this.d.soundFiles.removeOthers(PROOF_PACK_ID, saved.file);
    return null;
  }

  /** The recorded taps, oldest first. */
  actions(): LogEntry[] {
    return this.d.logger.entries().filter((entry) => entry.event === 'action');
  }

  subscribe(listener: () => void): () => void {
    return this.d.logger.subscribe(listener);
  }

  private async select(packId: string): Promise<void> {
    await this.d.store.mutate((tx) => tx.setSetting('selectedPackId', packId));
    await this.d.publisher.publish();
  }
}
