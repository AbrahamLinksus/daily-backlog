/** What the M1 proof screen does (LLD §15). Removed with that screen at M2. */
import { epochOf, minutesAhead } from '../domain/dates';
import { notAcceptedText, soundProblemText } from '../domain/text';
import type { ClockPort } from '../ports/clock';
import type { SoundFiles } from '../ports/files';
import type { LogEntry, Logger } from '../ports/logger';
import type { IdPort, SoundTools } from '../ports/native';
import type { TaskStore } from '../ports/store';
import { errorCode } from './errorCode';
import type { Publisher } from './publisher';

/** The one pack that holds the chosen file. */
export const PROOF_PACK_ID = '00000000-0000-4000-8000-0000000000f1';
const SAMPLE_TITLE = 'Water the plants';
const EVENT_LIMIT = 10;

/** Words to show when a saved change was not accepted; nothing when it was. */
export type ChangeProblem = string | void;

export interface ReminderResult {
  /** When the stored reminder is due, in epoch milliseconds. */
  dueAt: number;
  /** Words to show when the task is saved but its publish was not accepted. */
  problem?: string;
}

/** A log entry that is not a recorded tap: its event name, and its error code if it has one. */
export interface ProofEvent {
  at: number;
  code: string;
}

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
  async setReminder(minutes: number): Promise<ReminderResult> {
    const now = this.d.clock.now();
    const id = this.d.ids.newId();
    const due = minutesAhead(now, minutes);
    await this.d.store.mutate((tx) =>
      tx.put({
        id,
        notionPageId: null,
        title: SAMPLE_TITLE,
        ...due,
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
    const dueAt = epochOf(due.day, due.time);
    if (await this.d.publisher.publishChecked()) return { dueAt };
    return { dueAt, problem: notAcceptedText.reminder };
  }

  async sound(): Promise<'crew' | 'file'> {
    return (await this.d.store.setting('selectedPackId')) === PROOF_PACK_ID ? 'file' : 'crew';
  }

  /** True when a file is chosen but none can be found or read, so the phone's default plays. */
  async soundMissing(): Promise<boolean> {
    return (await this.sound()) === 'file' && !this.currentFile();
  }

  /** A string says that the choice is saved but was not accepted. */
  useCrewTone(): Promise<ChangeProblem> {
    return this.select('crew');
  }

  /**
   * Picks a file, or a replacement for it. The message says why a file was refused (the old sound
   * then stays), or that the choice is saved but was not accepted. Null on success or when nothing
   * was picked.
   */
  async chooseSound(): Promise<string | null> {
    const uri = await this.d.soundFiles.pick();
    if (uri === null) return null;
    const before = this.currentFile();
    const saved = await this.d.soundTools.save(uri, this.d.soundFiles.folder(PROOF_PACK_ID));
    if ('problem' in saved) return soundProblemText[saved.problem];
    const notAccepted = await this.selectFile(before);
    // After the publish, so that Kotlin no longer names the old file (LLD §8.7). If that publish
    // failed it still does, and the phone's default plays until the next accepted one.
    this.removeOldSounds(saved.file);
    return notAccepted ?? null;
  }

  /** The recorded taps, oldest first. */
  actions(): LogEntry[] {
    return this.d.logger.entries().filter((entry) => entry.event === 'action');
  }

  /** The newest entries other than taps, newest first. Nothing else of an entry is passed on. */
  async events(): Promise<ProofEvent[]> {
    return this.d.logger
      .entries()
      .filter((entry) => entry.event !== 'action')
      .slice(-EVENT_LIMIT)
      .reverse()
      .map(({ at, event, data }) => ({
        at,
        code: typeof data.code === 'string' ? `${event} ${data.code}` : event,
      }));
  }

  subscribe(listener: () => void): () => void {
    return this.d.logger.subscribe(listener);
  }

  /** The path of the chosen file, '' when there is none, null when the folder cannot be read. */
  private currentFile(): string | null {
    try {
      const sound = this.d.soundFiles.newest(PROOF_PACK_ID);
      return sound?.kind === 'file' ? sound.path : '';
    } catch {
      return null;
    }
  }

  /** A file whose choice could not be saved is removed again, so that no publish uses it. */
  private async selectFile(before: string | null): Promise<ChangeProblem> {
    try {
      return await this.select(PROOF_PACK_ID);
    } catch (error) {
      // Not knowing what was there, nothing is removed.
      if (before !== null) this.removeOldSounds(before);
      throw error;
    }
  }

  /** A failed clean-up is only logged: it changes nothing the screen has to say. */
  private removeOldSounds(keep: string): void {
    try {
      this.d.soundFiles.removeOthers(PROOF_PACK_ID, keep);
    } catch (error) {
      this.d.logger.log('sound.cleanup_failed', { code: errorCode(error) });
    }
  }

  private async select(packId: string): Promise<ChangeProblem> {
    await this.d.store.mutate((tx) => tx.setSetting('selectedPackId', packId));
    if (!(await this.d.publisher.publishChecked())) return notAcceptedText.sound;
  }
}
