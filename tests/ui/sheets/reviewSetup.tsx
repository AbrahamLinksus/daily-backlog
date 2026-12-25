/**
 * The real shell and sheets over a fake store that the actions change as the real ones do. Each
 * test file does its own `jest.mock`.
 */
import { jest } from '@jest/globals';
import { render, screen } from '@testing-library/react-native';

import { addDays, dayOf, type Day } from '../../../src/domain/dates';
import type { Task } from '../../../src/domain/task';
import { Root } from '../../../src/ui/Root';
import { wait } from '../components/support';
import { FakeServices, task, taskId } from '../fakes/fakeServices';
import { fakePhone } from '../fakes/phone';

// The fake clock stands on Thursday 24 December at 14:10.
export const TODAY = dayOf(2026, 12, 24);
export const FRIDAY = dayOf(2026, 12, 25);
export const YESTERDAY = dayOf(2026, 12, 23);

export const on = (n: number, day: Day | null, changes: Partial<Task> = {}) =>
  task(n, { day, ...changes });

export function reviewServices(tasks: Task[]) {
  const services = new FakeServices();
  const { store, clock } = services;
  store.tasks = tasks;
  const patch = (id: string, change: Partial<Task>, message: string) => {
    store.change(store.tasks.map((t) => (t.id === id ? { ...t, ...change } : t)));
    return { task: null, message };
  };
  services.actions.toTomorrow = jest.fn(async (id: string) =>
    patch(id, { day: addDays(clock.now().day, 1) }, 'Moved'),
  );
  services.actions.toBacklog = jest.fn(async (id: string) => patch(id, { day: null }, 'Back'));
  services.actions.setDone = jest.fn(async (id: string) => patch(id, { done: true }, 'Done'));
  services.actions.schedule = jest.fn(async (id: string, day: Day) =>
    patch(id, { day }, 'Scheduled'),
  );
  services.actions.remove = jest.fn(async (id: string) => {
    store.change(store.tasks.filter((t) => t.id !== id));
    return { task: null, message: 'Deleted' };
  });
  return services;
}

export async function start(services: FakeServices, link = 'dailybacklog://review') {
  const phone = fakePhone(null);
  await render(<Root open={async () => services} />);
  await wait(500);
  await phone.open(link);
  await wait(500);
  return phone;
}

export const stored = (services: FakeServices, n: number) =>
  services.store.tasks.find((t) => t.id === taskId(n));

export const asked = (name: string) => screen.queryByRole('header', { name });
