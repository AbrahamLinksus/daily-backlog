/** What the screens may call. `app` builds it; `ui` only sees these methods. */
import { createContext, useContext } from 'react';

import type { Clock24, Day, Now } from '../domain/dates';
import type { Settings } from '../domain/settings';
import type { Task } from '../domain/task';
import type { Backup } from '../services/backup';
import type { Characters } from '../services/characters';
import type { Publisher } from '../services/publisher';
import type { ReminderSetup } from '../services/reminders';
import type { SyncService } from '../services/sync/syncService';
import type { TaskActions } from '../services/taskActions';

/** What the sync has not finished, as the screens show it. */
export interface SyncPending {
  /** Unsent changes, without the refused ones. */
  waiting: number;
  /** Changes that Notion refused: outbox rows in state `failed`. */
  failed: number;
  /**
   * How many tasks the open question about an empty Notion is about; null while none is open. Open
   * is the stored mark (D-88), also when another state has replaced `ask_empty`.
   */
  asked: number | null;
}

/**
 * 'changed': nothing was removed or kept, as the question is about another number now or could not
 * be answered. `pending` says whether it is still open.
 */
export type EmptyAnswer = 'done' | 'changed';

/** A Notion database as `connect` lists it. */
export type Database = Awaited<ReturnType<SyncService['connect']>>[number];

export interface Services {
  /**
   * The state of the sync is the setting `sync`. `pending` must not notify the store's
   * subscribers, as the screens call it each time the store changes.
   */
  sync: Pick<SyncService, 'syncNow' | 'connect' | 'disconnect'> & {
    /** `count` is the number the owner was asked about (D-88). */
    answerEmpty(remove: boolean, count: number): Promise<EmptyAnswer>;
    /** `keepAll` is the owner's yes to `OldDatabaseGoneError`. */
    choose(database: Database, answer?: { keepAll?: boolean }): Promise<{ count: number }>;
    pending(): Promise<SyncPending>;
  };
  reminders: Pick<
    ReminderSetup,
    | 'status'
    | 'open'
    | 'sendTest'
    | 'setTime'
    | 'setRemindersOn'
    | 'setCharacterSoundsOn'
    | 'setHideNamesOnWidget'
    | 'taskState'
  >;
  /** Whether the phone's reminders are behind what is saved. Read through `useRemindersBehind`. */
  publisher: Pick<Publisher, 'upToDate' | 'subscribe'>;
  actions: Pick<
    TaskActions,
    | 'add'
    | 'edit'
    | 'setDone'
    | 'schedule'
    | 'toBacklog'
    | 'toTomorrow'
    | 'snooze'
    | 'remove'
    | 'callItADay'
    | 'keepGoing'
  >;
  characters: Pick<
    Characters,
    | 'list'
    | 'artFor'
    | 'soundFor'
    | 'select'
    | 'remove'
    | 'make'
    | 'rename'
    | 'importFile'
    | 'exportFile'
    | 'checkPicture'
    | 'setPicture'
    | 'mirror'
    | 'setSound'
    | 'removeSound'
    | 'playSound'
    | 'stopSound'
  >;
  /**
   * The backup rows and the Restore screen. The folder and the last result are the settings
   * `backupFolderUri` and `lastBackup`: read them with `store.setting`, after `store.subscribe`.
   * `runDaily` is for after `chooseFolder`, as the app runs it by itself.
   */
  backup: Pick<Backup, 'chooseFolder' | 'runDaily' | 'chooseFile' | 'open' | 'plan' | 'restore'>;
  /**
   * Android's pickers. Each is null if the owner closes it or another picker is open, and rejects
   * if it cannot be used.
   */
  pickers: {
    pickPicture(): Promise<string | null>;
    pickSound(): Promise<string | null>;
    pickPackFile(): Promise<string | null>;
    pickFolder(): Promise<string | null>;
  };
  /** Open them through `useDialogs`. */
  dialogs: {
    pickDate(start: Day | null, min: Day | null): Promise<Day | null>;
    pickTime(start: Clock24 | null): Promise<Clock24 | null>;
  };
  /** Add widget: shown only while `canPin` answers true. */
  widget: {
    canPin(): Promise<boolean>;
    requestPin(): Promise<boolean>;
  };
  /** For reading only: a task changes through `actions`. */
  store: {
    all(): Promise<Task[]>;
    setting<K extends keyof Settings>(k: K): Promise<Settings[K]>;
    subscribe(listener: () => void): () => void;
  };
  clock: { now(): Now };
}

export const ContainerContext = createContext<Services | null>(null);

export function useServices(): Services {
  const services = useContext(ContainerContext);
  if (!services) throw new Error('No ContainerContext above this component');
  return services;
}
