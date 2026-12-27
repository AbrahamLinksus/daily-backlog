import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import { Root } from '../../../src/ui/Root';
import { FakeServices } from '../fakes/fakeServices';
import { fakePhone } from '../fakes/phone';
import { resetMotion } from '../reanimatedMock';
import { styleOf, wait } from '../components/support';
import { heading, hidden, modal, openSheet, press, say, sheetsOpen } from '../fakes/shell';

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
// Stand-ins, so that building a screen or a sheet never changes this file.
const mockStandIns = () =>
  jest.requireActual<typeof import('../fakes/standIns')>('../fakes/standIns');
jest.mock('../../../src/ui/today/TodayScreen', () => ({
  TodayScreen: () => mockStandIns().TodayStandIn(),
}));
jest.mock('../../../src/ui/screens/BacklogScreen', () => ({
  BacklogScreen: () => mockStandIns().BacklogStandIn(),
}));
jest.mock('../../../src/ui/screens/WeekScreen', () => ({
  WeekScreen: () => mockStandIns().WeekStandIn(),
}));
jest.mock('../../../src/ui/sheets/SheetContent', () => ({
  SheetContent: (props: { sheet: import('../../../src/ui/nav/navReducer').Sheet }) => {
    const { SheetStandIn } = mockStandIns();
    return <SheetStandIn sheet={props.sheet} />;
  },
}));

let phone: ReturnType<typeof fakePhone>;
let services: FakeServices;

beforeEach(() => {
  jest.useFakeTimers();
  resetMotion();
  mockWindow = { width: 390, height: 844, scale: 2, fontScale: 1 };
  services = new FakeServices();
  phone = fakePhone();
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

async function start() {
  await render(<Root open={async () => services} />);
  await wait(0);
}

describe('Shell tabs', () => {
  it('Shell starts on Today and marks the chosen tab as selected', async () => {
    await start();
    expect(screen.getByRole('tab', { name: 'Today' })).toBeSelected();

    await press('tab-backlog');

    expect(screen.getByRole('tab', { name: 'Backlog' })).toBeSelected();
    expect(screen.getByRole('tab', { name: 'Today' })).not.toBeSelected();
    expect(screen.queryByTestId('today-screen')).toBeNull();
    expect(screen.getByText('stand-in backlog 0')).toBeTruthy();
    await press('tab-week');
    expect(screen.getByText('stand-in week 2026-12-24')).toBeTruthy();
    await press('tab-today');
    expect(screen.getByTestId('today-screen')).toBeTruthy();
  });

  it('Shell takes two quick taps on a tab as one', async () => {
    await start();

    await fireEvent.press(screen.getByTestId('tab-week'));
    await fireEvent.press(screen.getByTestId('tab-week'));

    expect(screen.getByRole('tab', { name: 'Week' })).toBeSelected();
    expect(screen.getAllByText('stand-in week 2026-12-24')).toHaveLength(1);
  });

  it('Shell from 1200 wide shows all three side by side, with the + and no tabs', async () => {
    mockWindow = { width: 1200, height: 800, scale: 1, fontScale: 1 };

    await start();

    expect(screen.queryByTestId('tab-bar')).toBeNull();
    expect(screen.getByTestId('today-screen')).toBeTruthy();
    expect(screen.getByText('stand-in backlog 0')).toBeTruthy();
    expect(screen.getByText('stand-in week 2026-12-24')).toBeTruthy();
    await press('add-task');
    expect(heading('sheet add')).toBeTruthy();
  });
});

describe('Shell sheets', () => {
  it('Shell takes two quick taps on + as one sheet, and Close closes it', async () => {
    await start();

    await fireEvent.press(screen.getByTestId('add-task'));
    await fireEvent.press(screen.getByTestId('add-task', hidden));

    expect(sheetsOpen()).toBe(1);
    expect(heading('sheet add')).toBeTruthy();
    await press('sheet-close');
    expect(sheetsOpen()).toBe(0);
  });

  it('Shell hides the page from a screen reader and puts it on the sheet heading', async () => {
    const focus = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent');
    await start();
    const page = () => screen.getByTestId('page', hidden).props.importantForAccessibility;
    expect(page()).toBe('auto');

    await press('add-task');

    expect(page()).toBe('no-hide-descendants');
    expect(focus).toHaveBeenCalledWith(expect.anything(), 'focus');
  });

  it('Shell draws the toast over a sheet at the top, clear of its bottom button', async () => {
    await start();
    await press('add-task');

    await say('Saved');

    const room = screen.getByTestId('sheet-room', hidden);
    expect(room.queryAll((node) => node.props.testID === 'toast')).toHaveLength(1);
    expect(styleOf('toast').top).toBeGreaterThan(0);
    expect(styleOf('toast').bottom).toBeUndefined();
  });
});

describe('Shell sheet headings', () => {
  it.each([
    [1, 'row'],
    [2, undefined],
  ])('Shell at text size %d lays a sheet heading out as %s', async (fontScale, direction) => {
    mockWindow = { ...mockWindow, fontScale };
    await start();

    await press('add-task');

    const header = styleOf('sheet-header');
    expect([header.flexDirection, header.flexWrap]).toEqual([direction, undefined]);
  });
});

describe('Shell with two sheets', () => {
  it('Shell keeps a sheet under another, and a tap beside closes the top one', async () => {
    await start();
    await press('add-task');
    await phone.open('dailybacklog://review?day=2026-12-23');

    expect(sheetsOpen()).toBe(2);
    expect(heading('sheet review')).toBeTruthy();
    expect(heading('sheet add')).toBeNull();
    await wait(500);
    await press('backdrop');
    expect(heading('sheet add')).toBeTruthy();
    expect(sheetsOpen()).toBe(1);
  });

  it('Shell does not take a tap beside a sheet that has only just opened', async () => {
    await start();
    await fireEvent.press(screen.getByTestId('add-task'));

    await fireEvent.press(screen.getByTestId('backdrop', hidden));

    expect(sheetsOpen()).toBe(1);
  });

  it('Shell closes one sheet for two quick taps beside it', async () => {
    await start();
    await press('add-task');
    await openSheet({ k: 'settings' });
    await wait(500);

    await fireEvent.press(screen.getByTestId('backdrop', hidden));
    await fireEvent.press(screen.getByTestId('backdrop', hidden));

    expect(sheetsOpen()).toBe(1);
  });
});

describe('Shell back button', () => {
  it('Shell back closes the top sheet, then goes to Today, then leaves', async () => {
    await start();
    await press('tab-week');
    await press('add-task');
    await phone.open('dailybacklog://setup');

    await act(async () => modal()?.props.onRequestClose());
    expect(heading('sheet add')).toBeTruthy();
    await act(async () => modal()?.props.onRequestClose());
    expect(sheetsOpen()).toBe(0);

    expect(await phone.back()).toBe(true);
    expect(screen.getByRole('tab', { name: 'Today' })).toBeSelected();
    expect(await phone.back()).toBe(false);
  });

  it('Shell takes a back during the closing of a sheet as the next step, not the sheet', async () => {
    await start();
    await press('tab-backlog');
    await press('add-task');
    const closing = modal()?.props.onRequestClose as () => void;

    await act(async () => closing());
    await act(async () => closing());
    expect(screen.getByRole('tab', { name: 'Backlog' })).toBeSelected();
    await phone.back();

    expect(screen.getByRole('tab', { name: 'Today' })).toBeSelected();
  });
});

describe('Shell panels', () => {
  const open = async () => services;
  const resize = async (width: number) => {
    mockWindow = { width, height: 844, scale: 2, fontScale: 1 };
    await screen.rerender(<Root open={open} />);
    await wait(0);
  };

  it('Shell keeps each panel as its own view, however it is styled', async () => {
    await render(<Root open={open} />);
    await wait(0);
    await resize(1280);

    for (const id of ['panels', 'panel-today', 'panel-backlog', 'panel-week']) {
      expect(screen.getByTestId(id).props.collapsable).toBe(false);
    }
  });

  it('Shell keeps an open sheet and what was typed from one column to three and back', async () => {
    await render(<Root open={open} />);
    await wait(0);
    await openSheet({ k: 'add' });
    await press('type-add');

    await resize(1280);
    expect(screen.getByText('typed in add')).toBeTruthy();
    await resize(390);

    expect(screen.getByText('typed in add')).toBeTruthy();
    expect(sheetsOpen()).toBe(1);
  });
});
