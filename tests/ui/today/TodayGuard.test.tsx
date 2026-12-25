/** A tap acts on the row that was aimed at (LLD §9.5), and on nothing before it is known. */
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { StyleSheet, Vibration } from 'react-native';

import { resetMotion } from '../reanimatedMock';
import { followMotion, wait } from '../components/support';
import { taskId } from '../fakes/fakeServices';
import { day, planned, press, show, tickId, titles, todayServices } from './harness';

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
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 390, height: 844, scale: 2, fontScale: 1 }),
}));

let buzz: ReturnType<typeof jest.spyOn>;

beforeEach(() => {
  jest.useFakeTimers();
  resetMotion();
  followMotion();
  buzz = jest.spyOn(Vibration, 'vibrate').mockImplementation(() => undefined);
});
afterEach(() => {
  buzz.mockRestore();
  jest.useRealTimers();
});

describe('TodayScreen rows under a header that changes', () => {
  /** The first is the oldest, so ticking it leaves the order as it is. */
  const lastOpen = () => [planned(1), planned(2, { done: true }), planned(3, { done: true })];

  it('TodayScreen ignores a second tap when only the header moved the rows', async () => {
    const services = todayServices(lastOpen());
    await show(services);

    await fireEvent.press(screen.getByTestId(tickId(1)));
    await fireEvent.press(screen.getByTestId(tickId(2)));

    expect(titles()).toEqual(['Task 1', 'Task 2', 'Task 3']);
    expect(services.actions.setDone).toHaveBeenCalledTimes(1);
    expect(buzz).toHaveBeenCalledTimes(1);
  });

  it('TodayScreen lets the tick just made be taken back while the rows are guarded', async () => {
    const services = todayServices(day(0, 2));
    await show(services);
    await press(tickId(1));
    await act(async () => services.store.change([...services.store.tasks, planned(3)]));

    await fireEvent.press(screen.getByTestId(tickId(2)));
    await fireEvent.press(screen.getByTestId(tickId(1)));

    expect(jest.mocked(services.actions.setDone).mock.calls).toEqual([
      [taskId(1), true],
      [taskId(1), false],
    ]);
  });
});

describe('TodayScreen rows that hold still', () => {
  it('TodayScreen ignores a second tap on the row that moved in', async () => {
    const services = todayServices(day(0, 3));
    await show(services);

    await fireEvent.press(screen.getByTestId(tickId(1)));
    await fireEvent.press(screen.getByTestId(tickId(2)));
    expect(services.actions.setDone).toHaveBeenCalledTimes(1);

    await wait(400);
    await press(tickId(2));
    expect(services.actions.setDone).toHaveBeenCalledTimes(2);
  });

  it('TodayScreen holds a row while its save is running', async () => {
    const services = todayServices(day(0, 2));
    const save = jest.fn(() => new Promise<never>(() => undefined));
    services.actions.setDone = save;
    await show(services);

    await press(tickId(1));
    await press(tickId(1));

    expect(save).toHaveBeenCalledTimes(1);
  });

  it('TodayScreen keeps the status line as high without its link', async () => {
    await show(todayServices(day(2, 2)));

    const status = screen.getByText('Thursday, 2 of 2 done').parent;
    expect(StyleSheet.flatten(status?.props.style)).toMatchObject({ minHeight: 56 });
  });
});

describe('TodayScreen before the day off is read', () => {
  it('TodayScreen keeps the line and the link unseen, not the ordinary ones', async () => {
    const services = todayServices(day(0, 2));
    services.store.setting = () => new Promise<never>(() => undefined);

    await show(services);

    const text = screen.getByTestId('header-text', { includeHiddenElements: true });
    expect(StyleSheet.flatten(text.props.style)).toMatchObject({ opacity: 0 });
    expect(text.props.pointerEvents).toBe('none');
    expect(text.props.importantForAccessibility).toBe('no-hide-descendants');
  });
});
