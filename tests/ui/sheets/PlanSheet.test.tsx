/** Tomorrow's tasks, tapped in from the backlog (SPEC F-5). */
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, screen } from '@testing-library/react-native';

import { wait } from '../components/support';
import { taskId } from '../fakes/fakeServices';
import { press, sheetsOpen } from '../fakes/shell';
import { resetMotion } from '../reanimatedMock';
import { FRIDAY, YESTERDAY, asked, on, reviewServices, start, stored } from './reviewSetup';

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
jest.mock('../../../src/ui/today/TodayScreen', () => ({ TodayScreen: () => null }));

beforeEach(() => {
  jest.useFakeTimers();
  resetMotion();
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const backlog = (count: number) => Array.from({ length: count }, (_, i) => on(i + 1, null));

describe('PlanSheet', () => {
  it('PlanSheet taps a backlog task into tomorrow', async () => {
    const services = reviewServices(backlog(2));
    await start(services);
    expect(screen.getByText('Nothing planned yet.')).toBeTruthy();
    expect(screen.getByText('0 of 5')).toBeTruthy();

    await press(`plan-${taskId(1)}`);

    expect(stored(services, 1)).toMatchObject({ day: FRIDAY });
    expect(screen.getByText('Already planned: Task 1')).toBeTruthy();
    expect(screen.getByText('1 of 5')).toBeTruthy();
    expect(screen.queryByTestId(`plan-${taskId(1)}`)).toBeNull();
  });

  it('PlanSheet does not add the next task with the second tap of a double tap', async () => {
    const services = reviewServices(backlog(2));
    await start(services);

    await fireEvent.press(screen.getByTestId(`plan-${taskId(1)}`));
    await wait(100);
    await fireEvent.press(screen.getByTestId(`plan-${taskId(2)}`));
    await wait(500);

    expect(stored(services, 2)).toMatchObject({ day: null });
  });

  it('PlanSheet offers the eight most pressing tasks', async () => {
    await start(reviewServices(backlog(40)));

    expect(screen.getByTestId(`plan-${taskId(8)}`)).toBeTruthy();
    expect(screen.queryByTestId(`plan-${taskId(9)}`)).toBeNull();
  });
});

describe('PlanSheet ends', () => {
  it('PlanSheet warns about a full day and still adds', async () => {
    const full = [1, 2, 3, 4, 5].map((n) => on(n, FRIDAY));
    const services = reviewServices([...full, on(6, null)]);
    await start(services);
    expect(screen.queryByText("That's more than 5 tasks.")).toBeNull();

    await press(`plan-${taskId(6)}`);

    expect(stored(services, 6)).toMatchObject({ day: FRIDAY });
    expect(screen.getByText("That's more than 5 tasks.")).toBeTruthy();
    expect(screen.getByText('6 of 5')).toBeTruthy();
  });

  it('PlanSheet says that the backlog is empty, and Finish says what is planned', async () => {
    await start(reviewServices([on(1, FRIDAY)]));
    expect(screen.getByText('Your backlog is empty.')).toBeTruthy();

    await press('plan-finish');

    expect(sheetsOpen()).toBe(0);
    expect(screen.getByText('Friday is planned: 1 task')).toBeTruthy();
  });

  it('PlanSheet follows the review once the last task has its choice', async () => {
    await start(reviewServices([on(1, YESTERDAY), on(2, null)]));

    await press('review-backlog');

    expect(asked('Plan Friday')).toBeTruthy();
    expect(screen.getByTestId(`plan-${taskId(2)}`)).toBeTruthy();
  });
});

describe('PlanSheet Finish', () => {
  it('PlanSheet does not finish while an add is being saved', async () => {
    const services = reviewServices(backlog(2));
    let answer = () => {};
    services.actions.schedule = () =>
      new Promise((done) => (answer = () => done({ task: null, message: 'Scheduled' })));
    await start(services);

    await press(`plan-${taskId(1)}`);
    await press('plan-finish');
    expect(sheetsOpen()).toBe(1);

    await act(async () => answer());
    await press('plan-finish');
    expect(sheetsOpen()).toBe(0);
  });

  it('PlanSheet does not finish just after the rows moved', async () => {
    await start(reviewServices(backlog(2)));

    await fireEvent.press(screen.getByTestId(`plan-${taskId(1)}`));
    await wait(100);
    await fireEvent.press(screen.getByTestId('plan-finish'));
    expect(sheetsOpen()).toBe(1);

    await press('plan-finish');
    expect(sheetsOpen()).toBe(1);
    await wait(500);
    await press('plan-finish');
    expect(sheetsOpen()).toBe(0);
  });
});

describe('PlanSheet while it stays open', () => {
  it('PlanSheet at midnight plans the new tomorrow', async () => {
    const services = reviewServices(backlog(1));
    await start(services);

    await act(async () => services.clock.set(FRIDAY, 0, 0));
    await wait(60_000);

    expect(asked('Plan Saturday')).toBeTruthy();
  });
});
