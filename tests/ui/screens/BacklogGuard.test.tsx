import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, screen } from '@testing-library/react-native';

import { dayOf } from '../../../src/domain/dates';
import { saveFailedText } from '../../../src/domain/text';
import { DOUBLE_TAP_MS } from '../../../src/ui/components/useOnce';
import { LEAVING_MS } from '../../../src/ui/screens/backlog/useBacklogList';
import { followMotion, wait } from '../components/support';
import { FakeServices, task, taskId } from '../fakes/fakeServices';
import { fakePhone } from '../fakes/phone';
import { resetMotion } from '../reanimatedMock';
import { backlogTask, open, real, say, show, tap, titles } from './backlogSupport';

type Mocks = typeof import('../reanimatedMock');

jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default,
);
jest.mock('react-native-worklets', () => jest.requireActual<Mocks>('../reanimatedMock').worklets);
jest.mock(
  'react-native-reanimated',
  () => jest.requireActual<Mocks>('../reanimatedMock').reanimated,
);
beforeEach(() => {
  jest.useFakeTimers();
  resetMotion();
  followMotion();
  fakePhone();
  open.mockClear();
  say.mockClear();
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

/** A press without any wait, so that the test says how much time passes. */
const touch = async (testID: string) => {
  await fireEvent.press(screen.getByTestId(testID));
  await wait(0);
};
const button = (kind: string, n: number) => `backlog-${kind}-${taskId(n)}`;
const tick = (n: number) => `backlog-${taskId(n)}-tick`;

describe('BacklogScreen guard when a row leaves', () => {
  it('BacklogScreen a second tap on the row that moved up does nothing', async () => {
    const { saved } = await real(backlogTask(1), backlogTask(2));

    await touch(button('tomorrow', 1));
    expect(titles()).toEqual(['Task 2']);
    await touch(button('tomorrow', 2));
    await touch(button('pick', 2));
    await fireEvent.press(screen.getByRole('button', { name: 'Task 2' }));

    expect((await saved(2))?.day).toBeNull();
    expect(open).not.toHaveBeenCalled();
  });

  it('BacklogScreen a late undo tap does not finish the task that moved up', async () => {
    const { saved } = await real(backlogTask(1), backlogTask(2));
    await touch(tick(1));
    await wait(LEAVING_MS);
    expect(titles()).toEqual(['Task 2']);

    await touch(tick(2));

    expect((await saved(2))?.done).toBe(false);
  });
});

describe('BacklogScreen guard after its moment', () => {
  it('BacklogScreen a tap on another row shortly after works', async () => {
    const { saved } = await real(backlogTask(1), backlogTask(2));
    await touch(button('tomorrow', 1));
    await wait(DOUBLE_TAP_MS);

    await touch(button('tomorrow', 2));

    expect((await saved(2))?.day).toBe('2026-12-25');
  });

  it('BacklogScreen a double tap on the last task does not open New task', async () => {
    await real(backlogTask(1));
    await touch(button('tomorrow', 1));

    await touch('backlog-add');

    expect(open).not.toHaveBeenCalled();
  });
});

describe('BacklogScreen guard while a change is saved', () => {
  it('BacklogScreen ignores the other buttons of a row until its change is saved', async () => {
    const services = new FakeServices();
    services.store.tasks = [task(1)];
    services.actions.setDone = () => new Promise(() => undefined);
    const moved = jest.spyOn(services.actions, 'toTomorrow');
    await show(services);

    await touch(button('done', 1));
    await touch(button('tomorrow', 1));
    await touch(button('pick', 1));

    expect(moved).not.toHaveBeenCalled();
    expect(open).not.toHaveBeenCalled();
  });

  it('BacklogScreen a double tap acts once', async () => {
    const services = new FakeServices();
    services.store.tasks = [task(1)];
    const snoozed = jest.spyOn(services.actions, 'snooze');
    await show(services);

    await touch(button('snooze', 1));
    await touch(button('snooze', 1));

    expect(snoozed).toHaveBeenCalledTimes(1);
  });
});

describe('BacklogScreen guard and the taps it lets through', () => {
  it('BacklogScreen an undo just as another row leaves still reopens its task', async () => {
    const { saved } = await real(backlogTask(1), backlogTask(2));
    await touch(tick(1));
    await wait(450);
    await touch(tick(2));
    // Task 1 has left, its moment still runs, and task 2's own tick is ready again.
    await wait(DOUBLE_TAP_MS + 50);
    expect(titles()).toEqual(['Task 2']);

    await touch(tick(2));

    expect((await saved(2))?.done).toBe(false);
  });

  it('BacklogScreen an ignored tap leaves its button ready', async () => {
    const { saved } = await real(backlogTask(1), backlogTask(2));
    await touch(button('tomorrow', 1));
    await wait(DOUBLE_TAP_MS - 10);
    await touch(button('tomorrow', 2));
    await wait(20);

    await touch(button('tomorrow', 2));

    expect((await saved(2))?.day).toBe('2026-12-25');
  });
});

/** The save answers, but the list is read again only when the test says so. */
async function unread() {
  const services = new FakeServices();
  services.store.tasks = [task(1)];
  const moved = jest.spyOn(services.actions, 'toTomorrow');
  await show(services);
  return { services, moved };
}

describe('BacklogScreen guard between a save and the next read', () => {
  it('BacklogScreen after Done is saved does not move the task before the list shows it', async () => {
    const { moved } = await unread();

    await tap(button('done', 1));
    await tap(button('tomorrow', 1));
    await tap(button('pick', 1));

    expect(moved).not.toHaveBeenCalled();
    expect(open).not.toHaveBeenCalled();
  });

  it('BacklogScreen frees the row once the list is read again', async () => {
    const { services, moved } = await unread();
    await tap(button('done', 1));

    await act(async () => services.store.change([task(1)]));
    await tap(button('tomorrow', 1));

    expect(moved).toHaveBeenCalledTimes(1);
  });

  it('BacklogScreen after Done fails to save lets the task be moved', async () => {
    const { services, moved } = await unread();
    services.actions.setDone = async () => ({ task: null, message: saveFailedText });

    await tap(button('done', 1));
    await tap(button('tomorrow', 1));

    expect(moved).toHaveBeenCalledTimes(1);
  });
});

describe('BacklogScreen guard after a failed save', () => {
  it('BacklogScreen after a failed save says so and lets the row be used again', async () => {
    const services = new FakeServices();
    services.store.tasks = [task(1)];
    services.actions.toTomorrow = async () => ({ task: null, message: saveFailedText });
    await show(services);

    await tap(button('tomorrow', 1));
    await tap(button('pick', 1));

    expect(say).toHaveBeenCalledWith(saveFailedText);
    expect(titles()).toEqual(['Task 1']);
    expect(open).toHaveBeenCalledWith({ k: 'pick', id: taskId(1) });
  });
});

describe('BacklogScreen finished rows', () => {
  it('BacklogScreen gives each finished row its own time', async () => {
    const { actions } = await real(backlogTask(1), backlogTask(2), backlogTask(3));
    await act(() => actions.setDone(taskId(1), true));
    await wait(0);
    await wait(LEAVING_MS - 100);
    await act(() => actions.setDone(taskId(2), true));
    await wait(0);

    await wait(100);
    expect(titles()).toEqual(['Task 2', 'Task 3']);
    await wait(LEAVING_MS - 100);

    expect(titles()).toEqual(['Task 3']);
  });
});

describe('BacklogScreen rows that stop leaving', () => {
  it('BacklogScreen drops a finished row at once when the task is deleted', async () => {
    const { actions } = await real(backlogTask(1), backlogTask(2));
    await touch(tick(1));

    await act(() => actions.remove(taskId(1)));
    await wait(0);

    expect(titles()).toEqual(['Task 2']);
  });

  it('BacklogScreen drops a finished row at once when the task gets a day', async () => {
    const { actions } = await real(backlogTask(1), backlogTask(2));
    await touch(tick(1));

    await act(() => actions.schedule(taskId(1), dayOf(2026, 12, 28), null));
    await wait(0);

    expect(titles()).toEqual(['Task 2']);
  });

  it('BacklogScreen leaves no timer behind when it goes while a row is leaving', async () => {
    const services = new FakeServices();
    services.store.tasks = [task(1)];
    const shown = await show(services);
    const set = jest.spyOn(globalThis, 'setTimeout');
    const cleared = jest.spyOn(globalThis, 'clearTimeout');
    await act(async () => services.store.change([task(1, { done: true })]));
    const at = set.mock.calls.findIndex(([, ms]) => ms === LEAVING_MS);

    await shown.unmount();

    expect(at).toBeGreaterThanOrEqual(0);
    expect(cleared).toHaveBeenCalledWith(set.mock.results[at]?.value as number);
  });
});
