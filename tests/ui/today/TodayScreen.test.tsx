import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, screen } from '@testing-library/react-native';

import { dayOf, clockOf } from '../../../src/domain/dates';
import { colors } from '../../../src/ui/theme/tokens';
import { resetMotion } from '../reanimatedMock';
import { followMotion, styleOf, wait } from '../components/support';
import { taskId } from '../fakes/fakeServices';
import {
  day,
  failedSave,
  nav,
  planned,
  press,
  show,
  tickId,
  titles,
  toasts,
  todayServices,
  YESTERDAY,
} from './harness';

type Mocks = typeof import('../reanimatedMock');

let mockWindow = { width: 390, height: 844, scale: 2, fontScale: 1 };

jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default,
);
jest.mock('react-native-worklets', () => jest.requireActual<Mocks>('../reanimatedMock').worklets);
jest.mock(
  'react-native-reanimated',
  () => jest.requireActual<Mocks>('../reanimatedMock').reanimated,
);
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockWindow,
}));

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  resetMotion();
  followMotion();
  mockWindow = { width: 390, height: 844, scale: 2, fontScale: 1 };
});
afterEach(() => {
  jest.useRealTimers();
});

const picture = (state: string) => screen.queryByTestId(`crew-${state}`);
/** The header's line; the small header holds the same words. */
const line = () => String(screen.getByRole('header').props.children);

describe('TodayScreen the day', () => {
  it('TodayScreen shows the character, line, count and ranked tasks, finished ones last', async () => {
    const tasks = [
      planned(1, { done: true }),
      planned(2),
      planned(3, { deadline: dayOf(2026, 12, 25) }),
      planned(4, { done: true }),
      planned(5),
    ];

    await show(todayServices(tasks));

    expect(picture('started')).toBeTruthy();
    expect(line()).toBe('Two down. I barely moved.');
    expect(screen.getByText('Thursday, 2 of 5 done')).toBeTruthy();
    expect(screen.getByText('2 of 5 done', { includeHiddenElements: true })).toBeTruthy();
    expect(titles()).toEqual(['Task 3', 'Task 2', 'Task 5', 'Task 1', 'Task 4']);
  });

  it.each([
    [0, 'nothing_done', 'We have all day. Technically.'],
    [1, 'started', 'One down. I barely moved.'],
    [2, 'over_halfway', 'Two done. Smooth work.'],
    [3, 'nearly_there', "One to go. Don't stop now."],
    [4, 'all_done', 'All clear. Enjoy your evening.'],
  ])('TodayScreen with %s of 4 done shows the %s picture and line', async (done, state, words) => {
    await show(todayServices(day(done, 4)));

    expect(picture(state)).toBeTruthy();
    expect(line()).toBe(words);
  });
});

describe('TodayScreen after a tick', () => {
  it('TodayScreen after a tick changes the picture and line, and says the pun', async () => {
    const services = todayServices(day(0, 2));
    await show(services);

    await press(tickId(1));

    expect(services.actions.setDone).toHaveBeenCalledWith(taskId(1), true);
    expect(picture('nearly_there')).toBeTruthy();
    expect(line()).toBe("One to go. Don't stop now.");
    expect(titles()).toEqual(['Task 2', 'Task 1']);
    expect(toasts).toEqual(['Saved']);
  });
});

describe('TodayScreen the line', () => {
  it('TodayScreen with more than five tasks says that is a lot', async () => {
    await show(todayServices(day(1, 6)));

    expect(line()).toBe("That's a lot for one day. Move something?");
    expect(titles()).toHaveLength(6);
  });

  it('TodayScreen names a late task and marks its time', async () => {
    const due = dayOf(2026, 12, 24);
    await show(todayServices([planned(1, { time: clockOf(9, 0), deadline: due })]));

    expect(line()).toBe('“Task 1” is still waiting.');
    expect(styleOf('due-pill')).toMatchObject({ backgroundColor: colors.card });
    expect(screen.getByText('Due today')).toHaveStyle({ color: colors.accent });
    expect(screen.getByText('9:00 AM, late').parent).toHaveStyle({ color: colors.text });
  });

  it('TodayScreen with every task done offers no Call it a day', async () => {
    await show(todayServices(day(2, 2)));

    expect(screen.queryByTestId('call-it-a-day')).toBeNull();
  });
});

describe('TodayScreen call it a day', () => {
  it('TodayScreen shows the given up picture, and Keep going after all reverses it', async () => {
    await show(todayServices(day(1, 3)));

    await press('call-it-a-day');
    expect(picture('given_up')).toBeTruthy();
    expect(line()).toBe("That's enough for today.");
    expect(screen.getByText('2 tasks can wait.')).toBeTruthy();

    await press('keep-going');
    expect(picture('started')).toBeTruthy();
    expect(screen.getByText('Thursday, 1 of 3 done')).toBeTruthy();
  });

  it('TodayScreen tapped twice at once calls it a day and does not take it back', async () => {
    const services = todayServices(day(0, 2));
    const back = jest.fn(services.actions.keepGoing);
    services.actions.keepGoing = back;
    await show(services);

    await fireEvent.press(screen.getByTestId('call-it-a-day'));
    await fireEvent.press(screen.getByTestId('keep-going'));

    expect(back).not.toHaveBeenCalled();
  });

  it('TodayScreen ignores the call of an earlier day', async () => {
    const services = todayServices(day(0, 2));
    services.store.settings.gaveUpOn = YESTERDAY;

    await show(services);

    expect(picture('nothing_done')).toBeTruthy();
    expect(screen.getByTestId('call-it-a-day')).toBeTruthy();
  });
});

describe('TodayScreen left over', () => {
  const tasks = [
    planned(1, { done: true }),
    planned(2),
    planned(3, {}, YESTERDAY),
    planned(4, {}, YESTERDAY),
    planned(5, { done: true }, YESTERDAY),
  ];

  it('TodayScreen keeps open tasks of earlier days out of the list and the count', async () => {
    await show(todayServices(tasks));

    expect(screen.getByText('2 left over')).toBeTruthy();
    expect(screen.getByText('From earlier')).toBeTruthy();
    expect(screen.getByText('Thursday, 1 of 2 done')).toBeTruthy();
    expect(line()).toBe("One to go. Don't stop now.");
    expect(titles()).toEqual(['Task 2', 'Task 1']);
  });

  it('TodayScreen opens the review up to today from the block and from the link', async () => {
    await show(todayServices(tasks));

    await press('left-over-decide');
    await press('today-review');

    const review = { k: 'review', upTo: '2026-12-24' };
    expect(jest.mocked(nav.open).mock.calls).toEqual([[review], [review]]);
  });
});

describe('TodayScreen over night', () => {
  it('TodayScreen at midnight turns the open tasks into left over ones', async () => {
    const services = todayServices(day(1, 3));
    await services.actions.callItADay();
    await show(services);

    services.clock.set(dayOf(2026, 12, 25), 0, 0);
    await wait(60_000);

    expect(screen.getByText('2 left over')).toBeTruthy();
    expect(screen.getByText('Friday, 0 of 0 done')).toBeTruthy();
    expect(line()).toBe('Nothing planned for Friday.');
    expect(picture('nothing_done')).toBeTruthy();
  });
});

describe('TodayScreen buttons in the card', () => {
  // Jest lays nothing out: on a phone a face that may grow takes all the height the card has spare.
  it('TodayScreen lets none of them stretch', async () => {
    await show(todayServices([planned(1, {}, YESTERDAY)]));

    for (const id of ['today-pick-backlog', 'today-review', 'left-over-decide']) {
      expect(styleOf(`${id}-face`)).toMatchObject({ flexGrow: 0 });
    }
  });
});

describe('TodayScreen without tasks today', () => {
  it('TodayScreen offers the backlog', async () => {
    await show();

    expect(screen.getByText('Pick something small to start with.')).toBeTruthy();
    expect(screen.queryByTestId('call-it-a-day')).toBeNull();
    await press('today-pick-backlog');

    expect(nav.go).toHaveBeenCalledWith('backlog');
  });

  it('TodayScreen from 1200 wide has no button to a tab that already shows', async () => {
    mockWindow = { width: 1200, height: 800, scale: 1, fontScale: 1 };

    await show(todayServices(), 492, 750);

    expect(screen.queryByTestId('today-pick-backlog')).toBeNull();
  });
});

describe('TodayScreen rows', () => {
  it('TodayScreen opens the task and the settings', async () => {
    await show(todayServices(day(0, 1)));

    await fireEvent.press(screen.getByRole('button', { name: 'Task 1' }));
    await press('today-settings');

    expect(jest.mocked(nav.open).mock.calls).toEqual([
      [{ k: 'task', id: taskId(1) }],
      [{ k: 'settings' }],
    ]);
  });
});

describe('TodayScreen rows that change', () => {
  it('TodayScreen shows a change made elsewhere', async () => {
    const services = await show(todayServices(day(0, 2)));

    await act(async () => services.store.change([planned(7)]));

    expect(titles()).toEqual(['Task 7']);
  });

  it('TodayScreen says when a tick was not saved, and the task stays open', async () => {
    const services = todayServices(day(0, 2));
    services.actions.setDone = failedSave;
    await show(services);

    await press(tickId(1));

    expect(toasts).toEqual(["That didn't save. Try again."]);
    expect(screen.getByTestId(tickId(1)).props.accessibilityState.checked).toBe(false);
  });

  it('TodayScreen slides in only a task that arrives while it shows', async () => {
    const services = await show(todayServices(day(0, 1)));
    await wait(1000);

    await act(async () => services.store.change([...services.store.tasks, planned(2)]));

    expect(styleOf(`today-${taskId(1)}`)).toMatchObject({ opacity: 1 });
    expect(styleOf(`today-${taskId(2)}`)).toMatchObject({ opacity: 0 });
  });

  it('TodayScreen slides in the first task of an empty day', async () => {
    const services = await show();

    await act(async () => services.store.change([planned(1)]));

    expect(styleOf(`today-${taskId(1)}`)).toMatchObject({ opacity: 0 });
  });
});
