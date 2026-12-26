/** Restoring a backup file (LLD §10.4, §10.5). Nothing changes before the safety copy is saved. */
import { parseBackup, type BackupFile, type BackupSettings } from '../domain/backup/format';
import {
  planRestore,
  sameRemovals,
  withoutPastSnooze,
  withoutPastSnoozes,
  type RestorePlan,
} from '../domain/backup/restorePlan';
import { NotABackupError, StoreBusyError } from '../domain/errors';
import type { Task } from '../domain/task';
import type { ClockPort } from '../ports/clock';
import type { PickedFiles, RestoreSync } from '../ports/restore';
import type { ActionDrain } from './drain';
import { errorCode } from './errorCode';
import type { Publisher } from './publisher';
import { applyPlan } from './restoreApply';
import { RestoreCopy, type SafetyCopyDeps } from './safetyCopy';
import type { SyncRequester } from './taskActions';

export interface RestoreDeps extends SafetyCopyDeps {
  clock: ClockPort;
  picked: PickedFiles;
  drain: Pick<ActionDrain, 'drain'>;
  publisher: Pick<Publisher, 'publish'>;
  sync: RestoreSync;
  /** Asked to send what was restored. */
  sender: SyncRequester;
}

export interface OpenedBackup {
  day: BackupFile['day'];
  count: number;
  file: BackupFile;
}

export type Restored = { kind: 'done' } | { kind: 'changed'; plan: RestorePlan };

/** How often a safety copy is made again because the tasks changed under it. */
const ATTEMPTS = 3;

/** Runs a job after whatever else uses the backup files. */
export type InTurn = <T>(job: () => Promise<T>) => Promise<T>;

interface Held {
  tasks: Task[];
  settings: BackupSettings;
}

type Reader = Pick<RestoreDeps['store'], 'setting'>;

async function settingsOf(from: Reader['setting']): Promise<BackupSettings> {
  return {
    morning: await from('morning'),
    evening: await from('evening'),
    remindersOn: await from('remindersOn'),
    hideNamesOnWidget: await from('hideNamesOnWidget'),
    characterSoundsOn: await from('characterSoundsOn'),
  };
}

const same = (a: Held, b: Held): boolean => JSON.stringify(a) === JSON.stringify(b);

const byId = (tasks: Task[]): Task[] => [...tasks].sort((a, b) => a.id.localeCompare(b.id));

/** A restore that would write nothing needs no copy, and so pushes no older copy out. */
const changesNothing = (plan: RestorePlan, file: BackupFile, held: Held): boolean =>
  plan.update.length + plan.create.length + plan.remove.length === 0 &&
  Object.entries(held.settings).every(
    ([key, value]) => new Map(Object.entries(file.settings)).get(key) === value,
  );

export class Restore {
  private running: { file: BackupFile; result: Promise<Restored> } | null = null;

  constructor(
    private readonly d: RestoreDeps,
    private readonly inTurn: InTurn,
  ) {}

  /** A file that is not a whole backup, or cannot be read, is a `NotABackupError`. */
  async open(uri: string): Promise<OpenedBackup> {
    let text: string;
    try {
      text = await this.d.picked.read(uri);
    } catch (error) {
      this.d.logger.log('restore.read_failed', { code: errorCode(error) });
      // No cause: the library's message can hold the file's address.
      throw new NotABackupError('The file cannot be read.');
    }
    const file = parseBackup(text);
    if (!file) throw new NotABackupError('Not a whole backup of this app.');
    return { day: file.day, count: file.tasks.length, file };
  }

  async plan(file: BackupFile): Promise<RestorePlan> {
    const older = await this.d.sync.beforeRestore(file.doneSince);
    await this.d.drain.drain();
    const storeSeq = await this.d.store.storeSeq();
    const tasks = await this.d.store.all();
    return { ...this.planFor(file, tasks, older), storeSeq };
  }

  /** A second tap while the first is under way gets the first one's answer. */
  restore(file: BackupFile, shown: RestorePlan): Promise<Restored> {
    if (this.running?.file === file) return this.running.result;
    const result = this.start(file, shown).finally(() => {
      if (this.running?.result === result) this.running = null;
    });
    this.running = { file, result };
    return result;
  }

  private async start(file: BackupFile, shown: RestorePlan): Promise<Restored> {
    // Outside the turn: a slow network holds up no daily backup.
    const older = await this.d.sync.beforeRestore(file.doneSince);
    return this.inTurn(() => this.commit(file, shown, older));
  }

  /** A snooze that is over counts as none, in the file and on the phone. */
  private planFor(file: BackupFile, tasks: Task[], older: Task[]): RestorePlan {
    const now = this.d.clock.now().ms;
    return planRestore(withoutPastSnoozes(file, now), tasks.map(withoutPastSnooze(now)), older);
  }

  private async commit(file: BackupFile, shown: RestorePlan, older: Task[]): Promise<Restored> {
    const copy = new RestoreCopy(this.d);
    try {
      return await this.attempts(file, shown, older, copy);
    } finally {
      await copy.discardUnlessKept();
    }
  }

  private async attempts(
    file: BackupFile,
    shown: RestorePlan,
    older: Task[],
    copy: RestoreCopy,
  ): Promise<Restored> {
    for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
      await this.d.drain.drain();
      const storeSeq = await this.d.store.storeSeq();
      const held = await this.held();
      const plan = { ...this.planFor(file, held.tasks, older), storeSeq };
      // First: a yes repeated after the restore has nothing left to ask about.
      if (changesNothing(plan, file, held)) return { kind: 'done' };
      if (!sameRemovals(shown, plan)) return { kind: 'changed', plan };
      await copy.save(held.tasks, held.settings, this.d.clock.now());
      if (!(await this.applyOrKeep(file, held, older, copy))) continue;
      copy.keep();
      await copy.pruneOlder();
      return this.done();
    }
    throw new StoreBusyError('The tasks kept changing.');
  }

  private async held(): Promise<Held> {
    const tasks = byId(await this.d.store.all());
    return { tasks, settings: await settingsOf((key) => this.d.store.setting(key)) };
  }

  /**
   * A transaction that threw may still have been carried out. Its copy is given up only if the
   * phone is read to hold just what was copied.
   */
  private async applyOrKeep(
    file: BackupFile,
    copied: Held,
    older: Task[],
    copy: RestoreCopy,
  ): Promise<boolean> {
    try {
      return await this.apply(file, copied, older);
    } catch (error) {
      const untouched = await this.held().then(
        (now) => same(now, copied),
        () => false,
      );
      if (!untouched) copy.keep();
      throw error;
    }
  }

  /**
   * False, with no task or setting written, if the phone no longer holds what the safety copy
   * holds. The plan is built again from what the transaction reads.
   */
  private apply(file: BackupFile, copied: Held, older: Task[]): Promise<boolean> {
    return this.d.store.mutate(async (tx) => {
      const inside: Held = {
        tasks: byId(await tx.all()),
        settings: await settingsOf((key) => tx.getSetting(key)),
      };
      // `all` outside a transaction and inside give the same members in the same order.
      if (!same(inside, copied)) return false;
      const plan = this.planFor(file, inside.tasks, older);
      await applyPlan(tx, plan, file.settings, this.d.clock.now().ms);
      return true;
    });
  }

  /** The answer does not wait. `quietPast`: a restored time already past must not ring now. */
  private done(): Restored {
    void this.d.publisher.publish({ quietPast: true }).then(() => this.d.sender.afterChange());
    return { kind: 'done' };
  }
}
