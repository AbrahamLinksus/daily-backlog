/** What the screens may call. `app` builds it; `ui` only sees these methods. */
import { createContext, useContext } from 'react';

import type { ReminderSetup } from '../services/reminders';

export interface Services {
  reminders: Pick<ReminderSetup, 'status' | 'open'>;
}

export const ContainerContext = createContext<Services | null>(null);

export function useServices(): Services {
  const services = useContext(ContainerContext);
  if (!services) throw new Error('No ContainerContext above this component');
  return services;
}
