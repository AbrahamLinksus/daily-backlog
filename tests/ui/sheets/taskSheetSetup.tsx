/** Steps that the Task sheet's tests share. Each file does its own `jest.mock`. */
import { jest } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { dayOf } from '../../../src/domain/dates';
import type { Task } from '../../../src/domain/task';
import { NavContext, type Nav } from '../../../src/ui/nav/NavContext';
import { ToastContext } from '../../../src/ui/nav/ToastContext';
import { ContainerContext } from '../../../src/ui/services';
import { SheetUnsaved } from '../../../src/ui/sheets/SheetContext';
import { TaskSheet } from '../../../src/ui/sheets/TaskSheet';
import { wait } from '../components/support';
import { FakeServices, task, taskId } from '../fakes/fakeServices';

// The fake clock stands on Thursday 24 December.
export const FRIDAY = dayOf(2026, 12, 25);
export const SUNDAY = dayOf(2026, 12, 27);
export const ID = taskId(1);

export type Actions = FakeServices['actions'];
export const answer = (message: string) => async () => ({ task: null, message });

export async function openEarly(changes: Partial<Task> = {}) {
  const services = new FakeServices();
  const stored = task(1, { title: 'Call the plumber', notes: 'Kitchen', ...changes });
  services.store.tasks = [stored];
  // Saves like the real one: the title is trimmed, and the lists hear of it.
  const edit = jest.fn<Actions['edit']>(async (_, patch) => {
    const title = patch.title === services.store.tasks[0]?.title ? patch.title : patch.title.trim();
    const saved = { ...patch, title };
    services.store.change(services.store.tasks.map((t) => ({ ...t, ...saved })));
    return { task: null, message: 'Saved' };
  });
  const setDone = jest.fn<Actions['setDone']>(answer('Done'));
  const toBacklog = jest.fn<Actions['toBacklog']>(answer('Back in your backlog'));
  Object.assign(services.actions, { edit, setDone, toBacklog });
  const toast = jest.fn<(message: string) => void>();
  const unsaved = jest.fn<(value: boolean) => void>();
  const openSheet = jest.fn<Nav['open']>();
  const close = jest.fn<() => void>();
  const none = () => undefined;
  const nav: Nav = { tab: 'today', sheets: [], go: none, open: openSheet, replace: none, close };
  await render(
    <ContainerContext.Provider value={services}>
      <ToastContext.Provider value={toast}>
        <NavContext.Provider value={nav}>
          <SheetUnsaved.Provider value={unsaved}>
            <TaskSheet sheet={{ k: 'task', id: ID }} />
          </SheetUnsaved.Provider>
        </NavContext.Provider>
      </ToastContext.Provider>
    </ContainerContext.Provider>,
  );
  const storeChange = (next: Partial<Task>) =>
    act(async () => services.store.change([{ ...stored, ...next }]));
  return { services, edit, setDone, toBacklog, toast, unsaved, openSheet, close, storeChange };
}

/** Opens the sheet and waits out the double-tap time. */
export async function open(changes: Partial<Task> = {}) {
  const opened = await openEarly(changes);
  await wait(500);
  return opened;
}

/** Presses and waits out the double-tap time. */
export async function press(testID: string) {
  await fireEvent.press(screen.getByTestId(testID));
  await wait(500);
}

export const type = (field: 'title' | 'notes', text: string) =>
  fireEvent.changeText(screen.getByTestId(`task-${field}`), text);
export const value = (field: 'title' | 'notes') =>
  screen.getByTestId(`task-${field}`).props.value as string;
