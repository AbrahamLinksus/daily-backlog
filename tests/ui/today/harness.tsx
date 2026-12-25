/** Today with fakes behind it, and a shell that records where it is told to go. */
import { jest } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { dayOf, type Day } from '../../../src/domain/dates';
import type { Task } from '../../../src/domain/task';
import { saveFailedText } from '../../../src/domain/text';
import { taskFeed } from '../../../src/ui/hooks/taskFeed';
import { NavContext, type Nav } from '../../../src/ui/nav/NavContext';
import { ToastContext } from '../../../src/ui/nav/ToastContext';
import { ContainerContext } from '../../../src/ui/services';
import { TodayScreen } from '../../../src/ui/today/TodayScreen';
import { wait } from '../components/support';
import { FakeServices, task, taskId } from '../fakes/fakeServices';

export const DAY = dayOf(2026, 12, 24);
export const YESTERDAY = dayOf(2026, 12, 23);

export const planned = (n: number, changes: Partial<Task> = {}, day: Day = DAY) =>
  task(n, { day, ...changes });

/** `done` finished of `total` tasks planned today. */
export const day = (done: number, total: number) =>
  Array.from({ length: total }, (_, i) => planned(i + 1, { done: i < done }));

export const tickId = (n: number) => `today-${taskId(n)}-tick`;

/** Actions that change the fake store as the real ones change the real one. */
export function todayServices(tasks: Task[] = []) {
  const services = new FakeServices();
  const { store } = services;
  store.tasks = tasks;
  const saved = { task: null, message: 'Saved' };
  services.characters.artFor = (_, state) => ({ kind: 'crew', name: state });
  services.actions.setDone = jest.fn(async (id: string, done: boolean) => {
    store.change(store.tasks.map((t) => (t.id === id ? { ...t, done } : t)));
    return saved;
  });
  const gaveUp = (on: Day | null) => async () => {
    store.settings.gaveUpOn = on;
    store.change([...store.tasks]);
    return saved;
  };
  services.actions.callItADay = gaveUp(DAY);
  services.actions.keepGoing = gaveUp(null);
  return services;
}

export const failedSave = async () => ({ task: null, message: saveFailedText });

export const toasts: string[] = [];
export const nav: Nav = {
  tab: 'today',
  sheets: [],
  go: jest.fn<Nav['go']>(),
  open: jest.fn<Nav['open']>(),
  replace: jest.fn<Nav['replace']>(),
  close: jest.fn<Nav['close']>(),
};

function wrapperFor(services: FakeServices) {
  return function Shell({ children }: { children: ReactNode }) {
    return (
      <ContainerContext.Provider value={services}>
        <ToastContext.Provider value={(message) => toasts.push(message)}>
          <NavContext.Provider value={nav}>{children}</NavContext.Provider>
        </ToastContext.Provider>
      </ContainerContext.Provider>
    );
  };
}

export const layout = (width: number, height: number) => ({
  nativeEvent: { layout: { x: 0, y: 0, width, height } },
});

/** Draws Today, not yet measured. */
export async function draw(services = todayServices()) {
  toasts.length = 0;
  await act(() => taskFeed(services.store).load());
  await render(<TodayScreen />, { wrapper: wrapperFor(services) });
  return services;
}

export async function show(services = todayServices(), width = 390, height = 760) {
  await draw(services);
  await fireEvent(screen.getByTestId('today-panel'), 'layout', layout(width, height));
  await fireEvent(screen.getByTestId('header-block'), 'layout', layout(width, 420));
  return services;
}

/** Presses and waits out the double-tap time. Needs fake timers. */
export async function press(testID: string) {
  await fireEvent.press(screen.getByTestId(testID));
  await wait(500);
}

export const scrollTo = (y: number) =>
  fireEvent.scroll(screen.getByTestId('today-scroll'), {
    nativeEvent: { contentOffset: { x: 0, y } },
  });

/** The titles of the rows, from the top. */
export const titles = () =>
  screen.queryAllByRole('checkbox').map((box) => String(box.props.accessibilityLabel));
