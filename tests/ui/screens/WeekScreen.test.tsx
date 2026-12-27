import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet, type ViewStyle } from 'react-native';

import { clockOf, dayOf } from '../../../src/domain/dates';
import type { Task } from '../../../src/domain/task';
import { NavContext, type Nav } from '../../../src/ui/nav/NavContext';
import { WeekScreen } from '../../../src/ui/screens/WeekScreen';
import { weekItems } from '../../../src/ui/screens/week/weekItems';
import { ContainerContext } from '../../../src/ui/services';
import { durations } from '../../../src/ui/theme/motion';
import { colors } from '../../../src/ui/theme/tokens';
import { followMotion, styleOf, wait } from '../components/support';
import { FakeServices, task, taskId } from '../fakes/fakeServices';
import { fakePhone } from '../fakes/phone';
import { motion, resetMotion } from '../reanimatedMock';

type Mocks = typeof import('../reanimatedMock');

let mockWindow = { width: 390, height: 844, scale: 2, fontScale: 1 };

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockWindow,
}));

jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default,
);
jest.mock('react-native-worklets', () => jest.requireActual<Mocks>('../reanimatedMock').worklets);
jest.mock(
  'react-native-reanimated',
  () => jest.requireActual<Mocks>('../reanimatedMock').reanimated,
);
/** Counts the drawings of each row's title. */
jest.mock('../../../src/ui/components/TitleText', () => {
  const real = jest.requireActual<typeof import('../../../src/ui/components/TitleText')>(
    '../../../src/ui/components/TitleText',
  );
  return {
    TitleText: (props: Parameters<typeof real.TitleText>[0]) => {
      mockDrawn(props.title);
      return real.TitleText(props);
    },
  };
});
const mockDrawn = jest.fn<(title: string) => void>();

const open = jest.fn<Nav['open']>();
const nav: Nav = {
  tab: 'week',
  sheets: [],
  go: jest.fn(),
  open,
  replace: open,
  close: jest.fn(),
};
let services: FakeServices;

beforeEach(() => {
  jest.useFakeTimers();
  resetMotion();
  followMotion();
  fakePhone();
  mockDrawn.mockClear();
  mockWindow = { width: 390, height: 844, scale: 2, fontScale: 1 };
  open.mockClear();
  // Thursday 24 December 2026, 2:10 PM.
  services = new FakeServices();
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

async function show(...tasks: Task[]) {
  services.store.tasks = tasks;
  await render(
    <ContainerContext.Provider value={services}>
      <NavContext.Provider value={nav}>
        <WeekScreen />
      </NavContext.Provider>
    </ContainerContext.Provider>,
  );
  await wait(0);
}

const headings = () =>
  screen
    .getAllByRole('header')
    .map((node) => node.props.accessibilityLabel as string | undefined)
    .filter(Boolean);
/** Every button's spoken name, from the top. */
const rows = () =>
  screen.getAllByRole('button').map((node) => node.props.accessibilityLabel as string);

const DEC_24 = dayOf(2026, 12, 24);
const DEC_30 = dayOf(2026, 12, 30);
const DEC_31 = dayOf(2026, 12, 31);

describe('WeekScreen days', () => {
  it('WeekScreen with no tasks shows today and six days, each free, and no Later', async () => {
    await show();

    expect(headings()).toEqual([
      'Today, 24 Dec',
      'Friday, 25 Dec',
      'Saturday, 26 Dec',
      'Sunday, 27 Dec',
      'Monday, 28 Dec',
      'Tuesday, 29 Dec',
      'Wednesday, 30 Dec',
    ]);
    expect(screen.getAllByText('Free')).toHaveLength(7);
    expect(screen.queryByText('Later')).toBeNull();
    expect(screen.getByRole('header', { name: 'Week' })).toBeTruthy();
  });

  it('WeekScreen shows time, lateness, deadline and done, and no backlog or past task', async () => {
    await show(
      task(1, { day: DEC_24, time: clockOf(9, 0) }),
      task(2, { day: DEC_24, done: true }),
      task(3, { day: DEC_30, deadline: DEC_31 }),
      task(4),
      task(5, { day: dayOf(2026, 12, 23) }),
    );

    expect(rows()).toEqual(['Task 1, 9:00 AM, late', 'Task 2, Done', 'Task 3, Due Thu 31 Dec']);
    expect(screen.getAllByText('Free')).toHaveLength(5);
  });
});

describe('WeekScreen headings and taps', () => {
  it('WeekScreen names the count on a day above the limit', async () => {
    await show(...[1, 2, 3, 4, 5, 6].map((n) => task(n, { day: DEC_24 })));

    expect(headings()[0]).toBe('Today, 24 Dec, 6 tasks');
  });

  it('WeekScreen opens the tapped task', async () => {
    await show(task(1, { day: DEC_24 }), task(2, { day: DEC_31 }));

    await fireEvent.press(screen.getByTestId(`week-${taskId(2)}`));

    expect(open).toHaveBeenCalledWith({ k: 'task', id: taskId(2) });
  });
});

describe('WeekScreen Later', () => {
  it('WeekScreen puts tasks seven or more days ahead under Later, by day then rank', async () => {
    await show(
      task(1, { day: dayOf(2027, 1, 8) }),
      task(2, { day: DEC_31 }),
      task(3, { day: DEC_31, deadline: dayOf(2027, 1, 20), time: clockOf(17, 30) }),
      task(4, { day: dayOf(2027, 12, 24) }),
    );

    expect(headings().at(-1)).toBe('Later');
    expect(rows()).toEqual([
      'Task 3, Thu 31 Dec, 5:30 PM, Due Wed 20 Jan',
      'Task 2, Thu 31 Dec',
      'Task 1, Fri 8 Jan',
      'Task 4, Fri 24 Dec 2027',
    ]);
  });

  it('WeekScreen moves a task under its day once that day is within the seven', async () => {
    await show(task(1, { day: DEC_31 }));
    expect(headings().at(-1)).toBe('Later');

    services.clock.set(dayOf(2026, 12, 25), 0, 0);
    await act(async () => void jest.advanceTimersByTime(60_000));

    expect(headings().at(-1)).toBe('Thursday, 31 Dec');
    expect(rows()).toEqual(['Task 1']);
    expect(screen.queryByText('Later')).toBeNull();
  });
});

describe('WeekScreen changes and finished tasks', () => {
  it('WeekScreen marks a row late once its minute has passed', async () => {
    await show(task(1, { day: DEC_24, time: clockOf(14, 10) }));
    expect(rows()).toEqual(['Task 1, 2:10 PM']);

    services.clock.set(DEC_24, 14, 11);
    await act(async () => void jest.advanceTimersByTime(60_000));

    expect(rows()).toEqual(['Task 1, 2:10 PM, late']);
  });

  it('WeekScreen keeps a finished task in Later', async () => {
    await show(task(1, { day: DEC_31, done: true }));

    expect(headings().at(-1)).toBe('Later');
    expect(rows()).toEqual(['Task 1, Thu 31 Dec, Done']);
  });
});

describe('WeekScreen arrival and width', () => {
  it('WeekScreen starts faded out on a phone', async () => {
    await show();

    expect(styleOf('week-screen').opacity).toBe(0);
  });

  it('WeekScreen with reduced motion is there at once', async () => {
    motion.reduced = true;

    await show();

    expect(styleOf('week-screen').opacity).toBe(1);
  });

  it('WeekScreen on a wide window does not fade and leaves room under the +', async () => {
    mockWindow = { ...mockWindow, width: 1280 };

    await show();

    expect(styleOf('week-screen').opacity).toBe(1);
    const list = screen.getByTestId('week-list');
    expect(list.props.contentContainerStyle).toEqual({ paddingBottom: 80 });
  });
});

describe('WeekScreen card and fade', () => {
  it('WeekScreen lays each slice over the one above, on spare room, with an opaque fill', async () => {
    await show(task(1, { day: DEC_24 }), task(2, { day: DEC_31 }));

    const slices = screen
      .getAllByTestId('week-slice')
      .map((node) => StyleSheet.flatten(node.props.style) as ViewStyle);

    expect(slices.map((s) => s.marginTop)).toEqual([0, ...slices.slice(1).map(() => -1)]);
    for (const above of slices.slice(0, -1)) {
      // The day's own 10 stays on top of the 1 that gets covered.
      expect([1, 11]).toContain(above.paddingBottom);
    }
    expect(slices.every((s) => s.backgroundColor === colors.card)).toBe(true);
  });

  it('WeekScreen is fully visible once its fade is over', async () => {
    await show();
    await wait(durations.switch);

    services.clock.set(DEC_24, 14, 11);
    await act(async () => void jest.advanceTimersByTime(60_000));

    expect(styleOf('week-screen').opacity).toBe(1);
  });
});

describe('WeekScreen with many tasks', () => {
  it('WeekScreen redraws no row when only the minute changes', async () => {
    await show(task(1, { day: DEC_24 }), task(2, { day: DEC_31 }));
    mockDrawn.mockClear();

    services.clock.set(DEC_24, 14, 11);
    await act(async () => void jest.advanceTimersByTime(60_000));

    expect(mockDrawn).not.toHaveBeenCalled();
  });

  it('WeekScreen draws only the first rows of thousands', async () => {
    await show(...Array.from({ length: 3000 }, (_, n) => task(n + 1, { day: DEC_31 })));

    expect(screen.getAllByRole('button').length).toBeLessThan(40);
  });

  it('weekItems keys every item once', () => {
    const items = weekItems([task(1, { day: DEC_24 }), task(2, { day: DEC_31 })], DEC_24);

    expect(new Set(items.map((item) => item.key)).size).toBe(items.length);
  });
});

describe('WeekScreen touch areas', () => {
  it('WeekScreen rows that touch take no tap outside themselves', async () => {
    await show(task(1, { day: DEC_24 }), task(2, { day: DEC_24 }));

    for (const n of [1, 2]) {
      expect(styleOf(`week-${taskId(n)}`)).toMatchObject({
        minHeight: 44,
        paddingVertical: 0,
        marginVertical: 0,
      });
    }
  });
});
