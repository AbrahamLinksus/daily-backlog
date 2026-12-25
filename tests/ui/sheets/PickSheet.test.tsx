import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { clockOf, dayOf } from '../../../src/domain/dates';
import type { Task } from '../../../src/domain/task';
import { saveFailedText } from '../../../src/domain/text';
import { NavContext, type Nav } from '../../../src/ui/nav/NavContext';
import { ToastContext } from '../../../src/ui/nav/ToastContext';
import { ContainerContext } from '../../../src/ui/services';
import { PickSheet } from '../../../src/ui/sheets/PickSheet';
import { SheetUnsaved } from '../../../src/ui/sheets/SheetContext';
import { wait } from '../components/support';
import { FakeServices, task, taskId } from '../fakes/fakeServices';

type Mocks = typeof import('../reanimatedMock');

jest.mock(
  'react-native-reanimated',
  () => jest.requireActual<Mocks>('../reanimatedMock').reanimated,
);

// The fake clock stands on Thursday 24 December at 14:10.
const FRIDAY = dayOf(2026, 12, 25);
const TODAY = dayOf(2026, 12, 24);

const others = () => [1, 2, 3, 4, 5].map((n) => task(n, { day: FRIDAY }));

async function open(picked: Partial<Task> = {}, rest: Task[] = [], inReview = false) {
  const services = new FakeServices();
  services.store.tasks = [task(9, picked), ...rest];
  const schedule = jest.fn<FakeServices['actions']['schedule']>(async () => ({
    task: null,
    message: 'Scheduled',
  }));
  services.actions.schedule = schedule;
  const close = jest.fn<() => void>();
  const toast = jest.fn<(message: string) => void>();
  const unsaved = jest.fn<(value: boolean) => void>();
  const nav: Nav = { tab: 'backlog', sheets: [], go: close, open: close, replace: close, close };
  await render(
    <ContainerContext.Provider value={services}>
      <ToastContext.Provider value={toast}>
        <NavContext.Provider value={nav}>
          <SheetUnsaved.Provider value={unsaved}>
            <PickSheet sheet={{ k: 'pick', id: taskId(9), inReview }} />
          </SheetUnsaved.Provider>
        </NavContext.Provider>
      </ToastContext.Provider>
    </ContainerContext.Provider>,
  );
  await wait(500);
  return { services, schedule, close, toast, unsaved };
}

async function press(testID: string) {
  await fireEvent.press(screen.getByTestId(testID));
  await wait(500);
}

beforeEach(() => {
  jest.useFakeTimers();
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('PickSheet', () => {
  it('PickSheet is headed by the task and waits for a day', async () => {
    await open();

    expect(screen.getByRole('header', { name: 'Task 9' })).toBeTruthy();
    expect(screen.getByText('Choose a day')).toBeTruthy();
    expect(screen.getByTestId('pick-submit')).toBeDisabled();
  });

  it('PickSheet schedules the day, shows the message and closes', async () => {
    const { schedule, close, toast, unsaved } = await open();

    await press(`day-${FRIDAY}`);
    expect(unsaved).toHaveBeenLastCalledWith(true);
    expect(screen.getByText('Pencil it in')).toBeTruthy();
    await press('pick-submit');

    expect(schedule).toHaveBeenCalledWith(taskId(9), FRIDAY, null);
    expect(toast).toHaveBeenCalledWith('Scheduled');
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('PickSheet stays open when nothing was saved', async () => {
    const { services, close } = await open();
    services.actions.schedule = async () => ({ task: null, message: saveFailedText });

    await press(`day-${FRIDAY}`);
    await press('pick-submit');

    expect(close).not.toHaveBeenCalled();
  });
});

describe('PickSheet button', () => {
  it('PickSheet shows the plain words alone for a task with plain labels', async () => {
    await open({ plainLabels: true });

    await press(`day-${FRIDAY}`);

    expect(screen.getByText('Schedule for Friday')).toBeTruthy();
    expect(screen.queryByText('Pick a day')).toBeNull();
  });
});

describe('PickSheet for a task with a day', () => {
  it('PickSheet starts from the day and time the task has', async () => {
    const { unsaved } = await open({ day: FRIDAY, time: clockOf(9, 0) });

    expect(screen.getByTestId(`day-${FRIDAY}`)).toBeSelected();
    expect(screen.getByText('9:00 AM')).toBeTruthy();
    expect(unsaved).not.toHaveBeenCalled();
  });

  it('PickSheet does not offer again a day that has passed', async () => {
    await open({ day: dayOf(2026, 12, 22) });

    expect(screen.getByTestId('pick-submit')).toBeDisabled();
  });

  it('PickSheet shows the date of a task planned later', async () => {
    await open({ day: dayOf(2027, 1, 8) });

    expect(screen.getByText('Friday 8 Jan')).toBeTruthy();
    expect(screen.getByTestId('day-later')).toBeSelected();
  });
});

describe('PickSheet from the review', () => {
  it('PickSheet starts with no day, and keeps the time for the day chosen', async () => {
    const { schedule, unsaved } = await open({ day: TODAY, time: clockOf(18, 0) }, [], true);

    expect(screen.getByTestId('pick-submit')).toBeDisabled();
    expect(unsaved).not.toHaveBeenCalled();
    await press(`day-${FRIDAY}`);
    expect(screen.getByText('6:00 PM')).toBeTruthy();
    await press('pick-submit');

    expect(schedule).toHaveBeenCalledWith(taskId(9), FRIDAY, clockOf(18, 0));
  });
});

describe('PickSheet checks', () => {
  it('PickSheet refuses a time that has passed', async () => {
    const { schedule } = await open({ day: TODAY, time: clockOf(9, 0) });

    await press('pick-submit');

    expect(screen.getByText('That time has passed. Pick a later one.')).toBeTruthy();
    expect(schedule).not.toHaveBeenCalled();
  });

  it('PickSheet warns before a sixth task and can add it anyway', async () => {
    const { schedule } = await open({}, others());

    await press(`day-${FRIDAY}`);
    await press('pick-submit');
    expect(screen.getByText('Friday already has 5 tasks')).toBeTruthy();
    await press('add-anyway');

    expect(schedule).toHaveBeenCalledWith(taskId(9), FRIDAY, null);
  });

  it('PickSheet does not warn for the day the task is already on', async () => {
    const { schedule } = await open({ day: FRIDAY }, others());

    await press('pick-submit');

    expect(schedule).toHaveBeenCalledTimes(1);
  });

  it('PickSheet says when the day is after the deadline', async () => {
    await open({ deadline: TODAY });

    await press(`day-${FRIDAY}`);

    expect(screen.getByText("That's after the deadline, Thursday 24 Dec.")).toBeTruthy();
  });
});

describe('PickSheet when its task changes', () => {
  it('PickSheet keeps the pick and shows a new title', async () => {
    const { services } = await open();
    await press(`day-${FRIDAY}`);

    await act(async () => services.store.change([task(9, { title: 'Renamed' })]));

    expect(screen.getByRole('header', { name: 'Renamed' })).toBeTruthy();
    expect(screen.getByTestId(`day-${FRIDAY}`)).toBeSelected();
  });

  it('PickSheet offers nothing for a task that was deleted', async () => {
    const { services } = await open();

    await act(async () => services.store.change([]));

    expect(screen.getByRole('header', { name: 'Pick a day' })).toBeTruthy();
    expect(screen.queryByTestId('pick-submit')).toBeNull();
  });
});
