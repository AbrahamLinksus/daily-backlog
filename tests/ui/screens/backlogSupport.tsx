/** What the Backlog screen's test files share. Each file does its own `jest.mock`. */
import { jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { dayOf } from '../../../src/domain/dates';
import type { StoredTask } from '../../../src/ports/store';
import { NavContext, type Nav } from '../../../src/ui/nav/NavContext';
import { ToastContext } from '../../../src/ui/nav/ToastContext';
import { BacklogScreen } from '../../../src/ui/screens/BacklogScreen';
import { ContainerContext, type Services } from '../../../src/ui/services';
import { task as stored } from '../../adapters/sqlite/fixtures';
import { servicesFixture } from '../../services/setup';
import { wait } from '../components/support';
import { FakeServices, taskId } from '../fakes/fakeServices';

/** Thursday 24 December 2026, 2:10 PM in the tests' zone. */
export const AT = Date.UTC(2026, 11, 24, 13, 10);
const build = servicesFixture();
export const open = jest.fn<Nav['open']>();
export const say = jest.fn<(message: string) => void>();
const nav: Nav = {
  tab: 'backlog',
  sheets: [],
  go: jest.fn(),
  open,
  replace: open,
  close: jest.fn(),
};

export async function show(services: Services) {
  const shown = await render(
    <ContainerContext.Provider value={services}>
      <ToastContext.Provider value={say}>
        <NavContext.Provider value={nav}>
          <BacklogScreen />
        </NavContext.Provider>
      </ToastContext.Provider>
    </ContainerContext.Provider>,
  );
  await wait(0);
  return shown;
}

export const backlogTask = (n: number, changes: Partial<StoredTask> = {}) =>
  stored({
    id: taskId(n),
    title: `Task ${n}`,
    day: null,
    time: null,
    createdAt: n,
    ...changes,
  });

/** The real actions on a real store, with everything native faked. */
export async function real(...tasks: StoredTask[]) {
  const built = await build();
  built.clock.value = { ms: AT, day: dayOf(2026, 12, 24), time: built.clock.value.time };
  await built.store.mutate(async (tx) => {
    for (const one of tasks) await tx.put(one);
  });
  const services: Services = {
    ...new FakeServices(),
    store: built.store,
    actions: built.actions,
    clock: built.clock,
  };
  await show(services);
  const saved = (n: number) => built.store.mutate((tx) => tx.get(taskId(n)));
  return { ...built, saved };
}

export const titles = () =>
  screen.getAllByRole('checkbox').map((node) => node.props.accessibilityLabel as string);

export async function tap(testID: string) {
  await fireEvent.press(screen.getByTestId(testID));
  await wait(500);
}
