/** The only way the app changes a task: save, then publish, then ask for a sync (LLD §4). */
import { SNOOZE_MS } from '../domain/alarmPlan';
import { addDays, clockAt, type Clock24, type Day, type Now } from '../domain/dates';
import { DAY_LIMIT } from '../domain/day';
import { StoreBusyError } from '../domain/errors';
import { labelsFor } from '../domain/labels';
import { backlogOf, tasksOn } from '../domain/rank';
import { notesOf, titleOf, type Task } from '../domain/task';
import { movedLine, saveFailedText, toastText } from '../domain/text';
import { reminderMessageText } from '../domain/textReminders';
import type { ClockPort } from '../ports/clock';
import type { IdPort } from '../ports/native';
import type { StoredTask, TaskStore, TaskTx } from '../ports/store';
import { lastChange, type ActionDrain } from './drain';
import type { Publisher } from './publisher';

export interface NewTask {
  title: string;
  day: Day | null;
  time: Clock24 | null;
  deadline: Day | null;
}

export interface Outcome {
  task: Task | null;
  /** The toast text. */
  message: string;
}

export interface SyncRequester {
  /** Returns at once. */
  afterChange(): void;
}

interface TaskActionsDeps {
  store: TaskStore;
  /** Taps recorded before a change made in the app are applied before it (LLD §3.4). */
  drain: Pick<ActionDrain, 'drain'>;
  publisher: Pick<Publisher, 'publish'>;
  sync: SyncRequester;
  clock: ClockPort;
  ids: IdPort;
}

/** The work of one action, inside its transaction. `now` is the moment of the tap. */
type Work = (tx: TaskTx, now: Now) => Promise<Outcome>;
type Patch = Partial<
  Pick<
    StoredTask,
    'title' | 'notes' | 'deadline' | 'day' | 'time' | 'done' | 'doneOn' | 'snoozedUntil'
  >
>;

const NOT_SAVED: Outcome = { task: null, message: saveFailedText };
const GONE: Outcome = { task: null, message: toastText.deleted };
/** A move opens the task again and ends its snooze. */
const MOVED = { done: false, doneOn: null, snoozedUntil: null };

function newTask(title: string, input: NewTask, id: string, at: number): StoredTask {
  return {
    id,
    notionPageId: null,
    title,
    day: input.day,
    time: input.day === null ? null : input.time,
    deadline: input.deadline,
    done: false,
    doneOn: null,
    notes: '',
    source: 'App',
    plainLabels: false,
    labels: { done: '', snooze: '', tomorrow: '', pick: '' },
    createdAt: at,
    changedAt: at,
    snoozedUntil: null,
  };
}

/** Where the new task stands in its day, or in the backlog. */
function addedText(all: Task[], added: Task, today: Day): string {
  const { day } = added;
  const list = day === null ? backlogOf(all) : tasksOn(all, day);
  const rank = list.findIndex((t) => t.id === added.id) + 1;
  return toastText.added(day, rank, list.length, today);
}

export class TaskActions {
  private last: Promise<unknown> = Promise.resolve();

  constructor(private readonly d: TaskActionsDeps) {}

  add(input: NewTask): Promise<Outcome> {
    const title = titleOf(input.title);
    if (title === null) return Promise.resolve(NOT_SAVED);
    return this.run(async (tx, now) => {
      const task = newTask(title, input, this.d.ids.newId(), now.ms);
      await tx.put(task);
      await tx.enqueue(task.id, 'create', now.ms);
      return { task, message: addedText(await tx.all(), task, now.day) };
    });
  }

  /**
   * A title or notes handed back as stored is kept whole: the limits apply only to changed text,
   * so that longer text from Notion is not cut and sent back.
   */
  edit(id: string, p: { title: string; notes: string; deadline: Day | null }): Promise<Outcome> {
    return this.run(async (tx, now) => {
      const t = await tx.get(id);
      // A blank title is refused also when the task is gone.
      const title = p.title === t?.title ? p.title : titleOf(p.title);
      if (title === null) return NOT_SAVED;
      if (!t) return GONE;
      const notes = p.notes === t.notes ? t.notes : notesOf(p.notes);
      const task = await this.save(tx, t, { title, notes, deadline: p.deadline }, now.ms);
      return { task, message: toastText.saved };
    });
  }

  setDone(id: string, done: boolean): Promise<Outcome> {
    return this.onTask(id, async (t, tx, now) => {
      // A task already so keeps its `doneOn`, also after midnight.
      const patch = t.done === done ? {} : { done, doneOn: done ? now.day : null };
      const task = await this.save(tx, t, patch, now.ms);
      return { task, message: done ? labelsFor(t).done : toastText.notDone };
    });
  }

  schedule(id: string, day: Day, time: Clock24 | null): Promise<Outcome> {
    return this.onTask(id, async (t, tx, now) => ({
      task: await this.save(tx, t, { ...MOVED, day, time }, now.ms),
      message: toastText.scheduled(day, time, now.day),
    }));
  }

  toBacklog(id: string): Promise<Outcome> {
    return this.onTask(id, async (t, tx, now) => ({
      task: await this.save(tx, t, { ...MOVED, day: null, time: null }, now.ms),
      message: toastText.toBacklog,
    }));
  }

  /** Keeps the time. */
  toTomorrow(id: string): Promise<Outcome> {
    return this.onTask(id, async (t, tx, now) => {
      const day = addDays(now.day, 1);
      const task = await this.save(tx, t, { ...MOVED, day }, now.ms);
      const total = tasksOn(await tx.all(), day).length;
      return { task, message: movedLine(day, total, DAY_LIMIT) };
    });
  }

  /**
   * Day and time stay. A done task has nothing to be reminded of. With reminders off, or on a day
   * called off (D-64), the snooze is saved and no time is promised: the plan leaves it out.
   */
  snooze(id: string): Promise<Outcome> {
    return this.onTask(id, async (t, tx, now) => {
      if (t.done) return { task: t, message: toastText.saved };
      const task = await this.save(tx, t, { snoozedUntil: now.ms + SNOOZE_MS }, now.ms);
      if (!(await tx.getSetting('remindersOn'))) {
        return { task, message: reminderMessageText.snoozedRemindersOff };
      }
      if ((await tx.getSetting('gaveUpOn')) === now.day) {
        return { task, message: reminderMessageText.snoozedWhileOff };
      }
      return { task, message: toastText.snoozed(labelsFor(t).snooze, clockAt(now.ms + SNOOZE_MS)) };
    });
  }

  remove(id: string): Promise<Outcome> {
    return this.onTask(id, async (t, tx, now) => {
      await tx.enqueue(t.id, 'trash', this.changeTime(t, now.ms));
      await tx.remove(t.id);
      return { task: null, message: toastText.deleted };
    });
  }

  /**
   * The flag is the day itself, so it ends at midnight. Published `quietPast`: replacing an
   * earlier day's flag puts that day's reminders back in the plan, and they must not ring now.
   */
  callItADay(): Promise<Outcome> {
    const work: Work = async (tx, now) => {
      await tx.setSetting('gaveUpOn', now.day);
      return { task: null, message: toastText.calledItADay };
    };
    const saved = this.run(work, { quietPast: true });
    return this.unlessOff(saved, reminderMessageText.calledItADayRemindersOff);
  }

  /** An earlier day's flag has ended by itself and stays, or its reminders would ring now. */
  keepGoing(): Promise<Outcome> {
    const saved = this.run(async (tx, now) => {
      if ((await tx.getSetting('gaveUpOn')) === now.day) await tx.setSetting('gaveUpOn', null);
      return { task: null, message: toastText.keptGoing };
    });
    return this.unlessOff(saved, reminderMessageText.keptGoingRemindersOff);
  }

  /**
   * `offText` while the Reminders switch is off: the usual words would promise reminders. Read after
   * the save, so that a switch that cannot be read does not undo it; the usual words then stand.
   */
  private async unlessOff(saved: Promise<Outcome>, offText: string): Promise<Outcome> {
    const outcome = await saved;
    if (outcome === NOT_SAVED) return outcome;
    const on = await this.d.store.setting('remindersOn').catch(() => true);
    return on ? outcome : { ...outcome, message: offText };
  }

  /** The later of the last change and the tap, by the clock as it is now. */
  private changeTime(t: StoredTask, at: number): number {
    return Math.max(lastChange(t, this.d.clock.now().ms), at);
  }

  /**
   * Writes what differs, and queues it for Notion unless only the phone keeps it. A patch that
   * changes nothing writes nothing, so a double tap does not count as a newer edit.
   */
  private async save(tx: TaskTx, t: StoredTask, patch: Patch, at: number): Promise<StoredTask> {
    const before = new Map<string, unknown>(Object.entries(t));
    const changed = Object.entries(patch).filter(([key, value]) => before.get(key) !== value);
    if (changed.length === 0) return t;
    const changedAt = this.changeTime(t, at);
    const next = { ...t, ...patch, changedAt };
    await tx.put(next);
    if (changed.some(([key]) => key !== 'snoozedUntil')) {
      await tx.enqueue(t.id, 'update', changedAt);
    }
    return next;
  }

  private onTask(
    id: string,
    work: (t: StoredTask, tx: TaskTx, now: Now) => Promise<Outcome>,
  ): Promise<Outcome> {
    return this.run(async (tx, now) => {
      const task = await tx.get(id);
      return task ? work(task, tx, now) : GONE;
    });
  }

  /** One at a time, in the order of the calls. */
  private run(work: Work, publish: { quietPast?: boolean } = {}): Promise<Outcome> {
    const now = this.d.clock.now();
    const outcome = this.last.then(() => this.perform(work, now, publish));
    this.last = outcome.catch(() => undefined);
    return outcome;
  }

  /** The answer does not wait for the publish, which may be slow and never rejects. */
  private async perform(work: Work, now: Now, publish: { quietPast?: boolean }): Promise<Outcome> {
    try {
      await this.drainFirst();
      const outcome = await this.d.store.mutate((tx) => work(tx, now));
      const published = this.d.publisher.publish(publish);
      // A refused action saved nothing to sync; taps drained before it still reach the phone.
      if (outcome !== NOT_SAVED) void published.then(() => this.d.sync.afterChange());
      return outcome;
    } catch (error) {
      if (error instanceof StoreBusyError) return NOT_SAVED;
      throw error;
    }
  }

  private async drainFirst(): Promise<void> {
    try {
      await this.d.drain.drain();
    } catch (error) {
      // Kotlin keeps the taps. The publish that follows drains again and logs what failed.
      if (error instanceof StoreBusyError) throw error;
    }
  }
}
