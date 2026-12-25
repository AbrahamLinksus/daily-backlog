import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { StyleSheet, type ViewStyle } from 'react-native';

import { dayOf, wallClock } from '../../../src/domain/dates';
import { rowWords } from '../../../src/ui/screens/backlog/rowWords';
import { LEAVING_MS } from '../../../src/ui/screens/backlog/useBacklogList';
import { durations } from '../../../src/ui/theme/motion';
import { shadows } from '../../../src/ui/theme/tokens';
import { followMotion, wait } from '../components/support';
import { FakeServices, task, taskId } from '../fakes/fakeServices';
import { fakePhone } from '../fakes/phone';
import { resetMotion } from '../reanimatedMock';
import { AT, backlogTask, open, real, say, show, tap, titles } from './backlogSupport';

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
/** Records each drawing of a row's `TaskRow`, with whether it was to slide in. */
jest.mock('../../../src/ui/components/TaskRow', () => {
  const real = jest.requireActual<typeof import('../../../src/ui/components/TaskRow')>(
    '../../../src/ui/components/TaskRow',
  );
  return {
    TaskRow: (props: Parameters<typeof real.TaskRow>[0]) => {
      mockDrawn(props.title, props.fresh);
      return real.TaskRow(props);
    },
  };
});
const mockDrawn = jest.fn<(title: string, fresh?: boolean) => void>();

beforeEach(() => {
  jest.useFakeTimers();
  resetMotion();
  followMotion();
  fakePhone();
  mockDrawn.mockClear();
  open.mockClear();
  say.mockClear();
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('BacklogScreen list', () => {
  it('BacklogScreen with tasks shows each one with its due date and four pun buttons', async () => {
    await real(backlogTask(1, { deadline: dayOf(2026, 12, 28), source: 'Chat' }), backlogTask(2));

    expect(screen.getByText('2 tasks without a day, soonest deadline first')).toBeTruthy();
    expect(screen.getByText('Due Mon 28 Dec')).toBeTruthy();
    expect(screen.getByText(/Added from chat/)).toBeTruthy();
    for (const n of [1, 2]) {
      for (const action of ['Done', 'Remind me in 1h', 'Move to Friday', 'Pick a day']) {
        expect(screen.getByRole('button', { name: `${action}, Task ${n}` })).toBeTruthy();
      }
    }
  });

  it('BacklogScreen leaves out tasks with a day and finished ones', async () => {
    await real(
      backlogTask(1),
      backlogTask(2, { day: dayOf(2026, 12, 24) }),
      backlogTask(3, { done: true, doneOn: dayOf(2026, 12, 23) }),
    );

    expect(titles()).toEqual(['Task 1']);
  });
});

describe('BacklogScreen order and empty state', () => {
  it('BacklogScreen after a deadline is added moves the last task above those without one', async () => {
    const { actions } = await real(backlogTask(1), backlogTask(2), backlogTask(3));
    expect(titles()).toEqual(['Task 1', 'Task 2', 'Task 3']);

    await act(() =>
      actions.edit(taskId(3), { title: 'Task 3', notes: '', deadline: dayOf(2026, 12, 31) }),
    );
    await wait(0);

    expect(titles()).toEqual(['Task 3', 'Task 1', 'Task 2']);
    expect(screen.getByText('Due Thu 31 Dec')).toBeTruthy();
  });

  it('BacklogScreen with nothing to show offers to add a task', async () => {
    await real();

    expect(screen.getByRole('header', { name: 'Your backlog is empty' })).toBeTruthy();
    await tap('backlog-add');

    expect(open).toHaveBeenCalledWith({ k: 'add' });
  });

  // Jest lays nothing out: on a phone a face that may grow takes the height its column has spare.
  it('BacklogScreen with nothing to show keeps the add button from stretching', async () => {
    await real();

    const face = screen.getByTestId('backlog-add-face');

    expect(StyleSheet.flatten(face.props.style)).toMatchObject({ flexGrow: 0 });
  });
});

describe('BacklogScreen buttons', () => {
  it('BacklogScreen remind me keeps the task and shows when', async () => {
    const { saved } = await real(backlogTask(1));

    await tap(`backlog-snooze-${taskId(1)}`);

    expect(screen.getByText('Reminder at 3:10 PM')).toBeTruthy();
    expect(say).toHaveBeenCalledWith('Snooze for 1h. Reminder at 3:10 PM');
    expect((await saved(1))?.day).toBeNull();
  });

  it('BacklogScreen done shows the task finished and then lets it go', async () => {
    const { saved } = await real(backlogTask(1), backlogTask(2));

    await fireEvent.press(screen.getByTestId(`backlog-done-${taskId(1)}`));
    await wait(0);

    expect(screen.getByRole('checkbox', { name: 'Task 1' })).toBeChecked();
    expect(titles()).toEqual(['Task 1', 'Task 2']);
    expect(screen.getByText('1 task without a day, soonest deadline first')).toBeTruthy();
    await wait(LEAVING_MS);
    expect(titles()).toEqual(['Task 2']);
    expect((await saved(1))?.done).toBe(true);
  });

  it('BacklogScreen a second tick on a finished task brings it back', async () => {
    const { saved } = await real(backlogTask(1));
    await fireEvent.press(screen.getByTestId(`backlog-${taskId(1)}-tick`));
    await wait(450);

    await fireEvent.press(screen.getByTestId(`backlog-${taskId(1)}-tick`));
    await wait(LEAVING_MS);

    expect(screen.getByRole('checkbox', { name: 'Task 1' })).not.toBeChecked();
    expect((await saved(1))?.done).toBe(false);
  });
});

describe('BacklogScreen other buttons', () => {
  it('BacklogScreen move to tomorrow takes the task to the next day', async () => {
    const { saved } = await real(backlogTask(1));

    await tap(`backlog-tomorrow-${taskId(1)}`);

    expect((await saved(1))?.day).toBe('2026-12-25');
    expect(say).toHaveBeenCalledWith('Moved to Friday');
    expect(screen.getByTestId('backlog-empty')).toBeTruthy();
  });

  it('BacklogScreen pick a day and the title open their sheets', async () => {
    await real(backlogTask(1));

    await tap(`backlog-pick-${taskId(1)}`);
    await fireEvent.press(screen.getByRole('button', { name: 'Task 1' }));

    expect(open).toHaveBeenNthCalledWith(1, { k: 'pick', id: taskId(1) });
    expect(open).toHaveBeenNthCalledWith(2, { k: 'task', id: taskId(1) });
  });
});

describe('BacklogScreen with many tasks', () => {
  const many = () => {
    const services = new FakeServices();
    services.store.tasks = Array.from({ length: 5000 }, (_, i) => task(i + 1));
    return services;
  };

  it('BacklogScreen with 5,000 tasks draws only the first rows', async () => {
    await show(many());

    expect(screen.getByText('5000 tasks without a day, soonest deadline first')).toBeTruthy();
    expect(screen.getAllByRole('checkbox').length).toBeLessThan(60);
  });

  it('BacklogScreen when a minute passes redraws only the row that changed', async () => {
    const services = many();
    services.store.tasks[0] = task(1, { snoozedUntil: 30_000 });
    await show(services);
    expect(screen.getByText(/Reminder at/)).toBeTruthy();
    // This test's store is read after the first draw, so every row slid in; let that end.
    await wait(durations.enter);
    mockDrawn.mockClear();

    services.clock.set(dayOf(2026, 12, 24), 14, 11, 60_000);
    await wait(60_000);

    expect(screen.queryByText(/Reminder at/)).toBeNull();
    expect(new Set(mockDrawn.mock.calls.map(([title]) => title))).toEqual(new Set(['Task 1']));
  });
});

describe('BacklogScreen new rows', () => {
  it('BacklogScreen marks a new task to slide in only for as long as the slide takes', async () => {
    const { actions } = await real(backlogTask(1));
    const drawnAs = () => mockDrawn.mock.calls.filter(([title]) => title === 'New').at(-1)?.[1];

    await act(() => actions.add({ title: 'New', day: null, time: null, deadline: null }));
    await wait(0);
    expect(drawnAs()).toBe(true);
    await wait(durations.enter);

    expect(drawnAs()).toBe(false);
  });
});

describe('BacklogScreen card', () => {
  it('BacklogScreen lays each slice over the one above, with the shadow below the last', async () => {
    await real(backlogTask(1), backlogTask(2), backlogTask(3));

    const [first, middle, last] = screen
      .getAllByTestId('backlog-slice')
      .map((node) => StyleSheet.flatten(node.props.style) as ViewStyle);

    expect(first).toMatchObject({ marginTop: 0, paddingBottom: 1 });
    expect(middle).toMatchObject({ marginTop: -1, paddingBottom: 1 });
    expect(last).toMatchObject({ marginTop: -1, paddingBottom: 20, boxShadow: shadows.cardEnd });
    expect(middle?.boxShadow).toBeUndefined();
  });
});

describe('rowWords', () => {
  it('rowWords of a past reminder shows none', () => {
    const now = new FakeServices().clock.value;

    const words = rowWords(task(1, { snoozedUntil: AT - 1 }), { ...now, ms: AT });

    expect(words.reminder).toBeNull();
  });

  it.each([
    ['set on', AT + 60_000],
    ['set before and ringing on', AT + 1],
  ])('rowWords of a reminder %s the day called off shows none', (_, snoozedUntil) => {
    const now = new FakeServices().clock.value;
    const off = wallClock(snoozedUntil).day;

    const words = rowWords(task(1, { snoozedUntil }), { ...now, ms: AT }, off);

    expect(words.reminder).toBeNull();
  });

  it('rowWords of a reminder after another day was called off shows it', () => {
    const now = new FakeServices().clock.value;

    const words = rowWords(
      task(1, { snoozedUntil: AT + 1 }),
      { ...now, ms: AT },
      dayOf(2020, 1, 1),
    );

    expect(words.reminder).not.toBeNull();
  });
});
