/** What the screens may call. `app` builds it; `ui` only sees these methods. */
import { createContext, useContext } from 'react';

import type { ProofSetup } from '../services/proofSetup';
import type { ReminderSetup } from '../services/reminders';

export interface Services {
  proof: Pick<
    ProofSetup,
    | 'setReminder'
    | 'sound'
    | 'soundMissing'
    | 'useCrewTone'
    | 'chooseSound'
    | 'actions'
    | 'events'
    | 'subscribe'
  >;
  reminders: Pick<ReminderSetup, 'status' | 'open'>;
}

export const ContainerContext = createContext<Services | null>(null);

export function useServices(): Services {
  const services = useContext(ContainerContext);
  if (!services) throw new Error('No ContainerContext above this component');
  return services;
}
