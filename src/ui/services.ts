/** What the screens may call. `app` builds it; `ui` only sees these methods. */
import { createContext, useContext } from 'react';

import type { Clock24, Day, Now } from '../domain/dates';
import type { Settings } from '../domain/settings';
import type { Task } from '../domain/task';
import type { Characters } from '../services/characters';
import type { ReminderSetup } from '../services/reminders';
import type { TaskActions } from '../services/taskActions';

export interface Services {
  reminders: Pick<ReminderSetup, 'status' | 'open'>;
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
  characters: Pick<Characters, 'list' | 'artFor' | 'soundFor' | 'select' | 'remove'>;
  /** Open them through `useDialogs`. */
  dialogs: {
    pickDate(start: Day | null, min: Day | null): Promise<Day | null>;
    pickTime(start: Clock24 | null): Promise<Clock24 | null>;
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
