/** "Discard what you typed?": the ways out of a sheet, in the real shell (D-59). */
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Keyboard } from 'react-native';

import { styleOf, wait } from '../components/support';
import { heading, hidden, press, sheetsOpen } from '../fakes/shell';
import { resetMotion } from '../reanimatedMock';
import { addWithText, back, question, start, valueOf } from './discardSetup';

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
jest.mock('../../../src/ui/today/TodayScreen', () => ({
  TodayScreen: () =>
    jest.requireActual<typeof import('../fakes/standIns')>('../fakes/standIns').TodayStandIn(),
}));

beforeEach(() => {
  jest.useFakeTimers();
  resetMotion();
  mockWindow = { width: 390, height: 844, scale: 2, fontScale: 1 };
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const WAYS_OUT: [string, () => Promise<void>][] = [
  ['Close', () => press('sheet-close')],
  ['back', back],
  ['a tap beside it', () => press('backdrop')],
];

describe.each(WAYS_OUT)('DiscardQuestion after %s', (_, leave) => {
  it('DiscardQuestion asks, and Keep writing loses nothing', async () => {
    await start();
    await addWithText();

    await leave();
    expect(question()).toBeTruthy();
    expect(heading('New task')).toBeNull();
    await press('discard-keep');

    expect(question()).toBeNull();
    expect(heading('New task')).toBeTruthy();
    expect(valueOf('add-title')).toBe('Water the plants');
  });
});

describe.each(WAYS_OUT)('DiscardQuestion answered Discard, after %s', (_, leave) => {
  it('DiscardQuestion closes the sheet on Discard, and it opens empty again', async () => {
    await start();
    await addWithText();

    await leave();
    await press('discard-confirm');

    expect(sheetsOpen()).toBe(0);
    await press('add-task');
    expect(valueOf('add-title')).toBe('');
  });
});

describe.each(WAYS_OUT)('DiscardQuestion without changes, after %s', (_, leave) => {
  it('DiscardQuestion does not ask about a sheet without changes', async () => {
    await start();
    await press('add-task');

    await leave();

    expect(sheetsOpen()).toBe(0);
  });
});

describe('DiscardQuestion and a double tap', () => {
  it('DiscardQuestion takes no answer from the second tap of the one that asked', async () => {
    await start();
    await addWithText();

    await fireEvent.press(screen.getByTestId('sheet-close'));
    await fireEvent.press(screen.getByTestId('discard-confirm'));

    expect(question()).toBeTruthy();
  });

  it('DiscardQuestion stays for a tap beside it straight after it came', async () => {
    await start();
    await addWithText();

    await fireEvent.press(screen.getByTestId('sheet-close'));
    await fireEvent.press(screen.getByTestId('backdrop', hidden));

    expect(question()).toBeTruthy();
  });

  it('DiscardQuestion leaves the sheet untouchable for a moment after it goes', async () => {
    await start();
    await addWithText();
    await press('sheet-close');
    const touches = () => screen.getByTestId('sheet-card').props.pointerEvents as string;

    await fireEvent.press(screen.getByTestId('discard-keep'));

    expect(touches()).toBe('none');
    await wait(500);
    expect(touches()).toBe('auto');
  });
});

describe('DiscardQuestion and what is around it', () => {
  it('DiscardQuestion takes back as Keep writing', async () => {
    await start();
    await addWithText();
    await press('sheet-close');

    await back();

    expect(question()).toBeNull();
    expect(valueOf('add-title')).toBe('Water the plants');
  });

  it('DiscardQuestion closes the keyboard and takes the screen reader there and back', async () => {
    const dismiss = jest.spyOn(Keyboard, 'dismiss');
    const focus = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent');
    await start();
    await addWithText();
    focus.mockClear();

    await press('sheet-close');
    expect(dismiss).toHaveBeenCalled();
    expect(focus).toHaveBeenCalledTimes(1);
    await press('discard-keep');

    expect(focus).toHaveBeenCalledTimes(2);
  });
});

describe('DiscardQuestion with large text', () => {
  it('DiscardQuestion puts Keep writing first, and does not stretch stacked buttons', async () => {
    mockWindow = { width: 320, height: 640, scale: 2, fontScale: 2 };
    await start();
    await addWithText();

    await press('sheet-close');

    const faces = screen.getAllByTestId(/^discard-(keep|confirm)-face$/);
    expect(faces.map((face) => face.props.testID)).toEqual([
      'discard-keep-face',
      'discard-confirm-face',
    ]);
    expect(styleOf('discard-keep-face').flexGrow).toBe(0);
    expect(styleOf('discard-confirm-face').flexGrow).toBe(0);
  });
});
