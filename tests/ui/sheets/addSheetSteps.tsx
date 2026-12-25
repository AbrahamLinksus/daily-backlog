/** Steps that the New task tests share. Each file does its own `jest.mock`. */
import { jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { dayOf } from '../../../src/domain/dates';
import type { Task } from '../../../src/domain/task';
import { NavContext, type Nav } from '../../../src/ui/nav/NavContext';
import { ToastContext } from '../../../src/ui/nav/ToastContext';
import { ContainerContext } from '../../../src/ui/services';
import { AddSheet } from '../../../src/ui/sheets/AddSheet';
import { SheetUnsaved } from '../../../src/ui/sheets/SheetContext';
import { wait } from '../components/support';
import { FakeServices, task } from '../fakes/fakeServices';

// The fake clock stands on Thursday 24 December at 14:10.
export const FRIDAY = dayOf(2026, 12, 25);
export const TODAY = dayOf(2026, 12, 24);

export const fullFriday = () => [1, 2, 3, 4, 5].map((n) => task(n, { day: FRIDAY }));

export async function open(tasks: Task[] = []) {
  const services = new FakeServices();
  services.store.tasks = tasks;
  const add = jest.fn<FakeServices['actions']['add']>(async () => ({
    task: null,
    message: 'Added',
  }));
  services.actions.add = add;
  const toast = jest.fn<(message: string) => void>();
  const unsaved = jest.fn<(value: boolean) => void>();
  const close = jest.fn<() => void>();
  const nav: Nav = { tab: 'today', sheets: [], go: close, open: close, replace: close, close };
  await render(
    <ContainerContext.Provider value={services}>
      <ToastContext.Provider value={toast}>
        <NavContext.Provider value={nav}>
          <SheetUnsaved.Provider value={unsaved}>
            <AddSheet />
          </SheetUnsaved.Provider>
        </NavContext.Provider>
      </ToastContext.Provider>
    </ContainerContext.Provider>,
  );
  await wait(500);
  return { services, add, toast, unsaved, close };
}

/** Presses and waits out the double-tap time. */
export async function press(testID: string) {
  await fireEvent.press(screen.getByTestId(testID));
  await wait(500);
}

export const type = (text: string) => fireEvent.changeText(screen.getByTestId('add-title'), text);
export const title = () => screen.getByTestId('add-title').props.value as string;
