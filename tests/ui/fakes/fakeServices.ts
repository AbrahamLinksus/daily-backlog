import { clockOf, dayOf, type Day, type Now } from '../../../src/domain/dates';
import type { Settings } from '../../../src/domain/settings';
import type { Task } from '../../../src/domain/task';
import type { Services, SyncPending } from '../../../src/ui/services';

export const taskId = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

export function task(n: number, changes: Partial<Task> = {}): Task {
  return {
    id: taskId(n),
    notionPageId: null,
    title: `Task ${n}`,
    day: null,
    time: null,
    deadline: null,
    done: false,
    doneOn: null,
    notes: '',
    source: 'App',
    plainLabels: false,
    labels: { done: '', snooze: '', tomorrow: '', pick: '' },
    createdAt: n,
    snoozedUntil: null,
    ...changes,
  };
}

const SETTINGS: Settings = {
  morning: clockOf(8, 0),
  evening: clockOf(21, 0),
  remindersOn: true,
  hideNamesOnWidget: false,
  characterSoundsOn: true,
  selectedPackId: 'crew',
  gaveUpOn: null,
  dataSourceId: null,
  databaseName: null,
  backupFolderUri: null,
  lastBackup: null,
  sync: { kind: 'not_connected' },
};

/** A store in memory that counts its reads and its listeners. */
export class FakeStore {
  tasks: Task[] = [];
  reads = 0;
  broken = false;
  readonly listeners = new Set<() => void>();
  readonly settings: Settings = { ...SETTINGS };

  all = async () => {
    this.reads += 1;
    if (this.broken) throw new Error('secret detail');
    return [...this.tasks];
  };

  setting = async <K extends keyof Settings>(k: K) => {
    if (this.broken) throw new Error('secret detail');
    return this.settings[k];
  };

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  /** As after a `mutate`. */
  change(tasks: Task[]) {
    this.tasks = tasks;
    this.listeners.forEach((listener) => listener());
  }
}

/** Starts on Thursday 24 December at 14:10. */
export class FakeClock {
  value: Now = { ms: 0, day: dayOf(2026, 12, 24), time: clockOf(14, 10) };

  now = () => this.value;

  set(day: Day, hours: number, minutes: number, ms = 0) {
    this.value = { ms, day, time: clockOf(hours, minutes) };
  }
}

const done = async () => ({ task: null, message: 'Saved' });

/** Up to date until a test says otherwise. */
export class FakePublisher {
  behind = false;
  readonly listeners = new Set<() => void>();

  upToDate = () => !this.behind;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  set(behind: boolean) {
    this.behind = behind;
    this.listeners.forEach((listener) => listener());
  }
}

export class FakeServices implements Services {
  publisher = new FakePublisher();
  store = new FakeStore();
  clock = new FakeClock();
  reminders: Services['reminders'] = {
    status: async () => ({
      notifications: true,
      channelOn: true,
      exactAlarms: true,
      batteryUnrestricted: true,
    }),
    open: async () => undefined,
    sendTest: async () => undefined,
    setTime: done,
    setRemindersOn: done,
    setCharacterSoundsOn: done,
    setHideNamesOnWidget: done,
    taskState: async () => 'open',
  };
  actions: Services['actions'] = {
    add: done,
    edit: done,
    setDone: done,
    schedule: done,
    toBacklog: done,
    toTomorrow: done,
    snooze: done,
    remove: done,
    callItADay: done,
    keepGoing: done,
  };
  characters: Services['characters'] = {
    list: async () => [],
    artFor: () => ({ kind: 'crew', name: 'nothing_done' }),
    soundFor: () => null,
    select: async () => undefined,
    remove: async () => undefined,
    make: async () => '',
    rename: async () => undefined,
    importFile: async () => ({ pack: { id: '', name: '', origin: 'imported' }, soundsDropped: 0 }),
    exportFile: async () => '',
    checkPicture: async () => ({ cutOff: false, seeThrough: true, animated: false }),
    setPicture: async () => undefined,
    mirror: async () => undefined,
    setSound: async () => undefined,
    removeSound: async () => undefined,
    playSound: async () => ({ muted: false }),
    stopSound: async () => undefined,
  };
  /** As with a closed picker, and no folder; T-79's tests replace what they need. */
  backup: Services['backup'] = {
    chooseFolder: async () => undefined,
    runDaily: async () => undefined,
    chooseFile: async () => null,
    open: () => Promise.reject(new Error('no file in this fake')),
    plan: async () => ({ update: [], create: [], remove: [], storeSeq: 0 }),
    restore: async () => ({ kind: 'done' }),
  };
  /** Each answers as a closed picker does. */
  pickers: Services['pickers'] = {
    pickPicture: async () => null,
    pickSound: async () => null,
    pickPackFile: async () => null,
    pickFolder: async () => null,
  };
  dialogs: Services['dialogs'] = { pickDate: async () => null, pickTime: async () => null };
  widget: Services['widget'] = { canPin: async () => false, requestPin: async () => false };
  /** What `sync.pending` answers. */
  unsent: SyncPending = { waiting: 0, failed: 0, asked: null };
  /** A sync changes nothing, and an answer to the question neither. */
  sync: Services['sync'] = {
    syncNow: async () => this.store.settings.sync,
    answerEmpty: async () => undefined,
    pending: async () => ({ ...this.unsent }),
    connect: async () => [],
    choose: async () => ({ count: this.store.tasks.length }),
    disconnect: async () => undefined,
  };
}
