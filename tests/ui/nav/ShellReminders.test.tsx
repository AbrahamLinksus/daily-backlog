import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import { reminderMessageText } from '../../../src/domain/textReminders';
import { BEHIND_AFTER_MS } from '../../../src/ui/hooks/useReminderState';

import { Root } from '../../../src/ui/Root';
import { FakeServices } from '../fakes/fakeServices';
import { fakePhone } from '../fakes/phone';
import { resetMotion } from '../reanimatedMock';
import { styleOf, wait } from '../components/support';
import { heading, openSheet, press, toasts } from '../fakes/shell';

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

const { alreadyDone, taskGone, notUpToDate } = reminderMessageText;
const TAP = 'dailybacklog://today?task=abc';
const notice = () => screen.queryByTestId('reminder-notice', { includeHiddenElements: true });
const behind = (now: boolean) => act(async () => services.publisher.set(now));

let announce: ReturnType<typeof jest.spyOn>;
const said = (words: string) =>
  announce.mock.calls.filter(([text]: unknown[]) => text === words).length;

beforeEach(() => {
  announce = jest
    .spyOn(AccessibilityInfo, 'announceForAccessibility')
    .mockImplementation(() => undefined);
  announce.mockClear();
});

describe('Shell after a tapped reminder', () => {
  it.each([
    ['done', alreadyDone],
    ['gone', taskGone],
  ] as const)('Shell says once that the task is %s', async (state, words) => {
    const asked: string[] = [];
    services.reminders.taskState = async (id) => (asked.push(id), state);
    phone = fakePhone(TAP);

    await start();

    expect(screen.getByText(words)).toBeTruthy();
    expect(asked).toEqual(['abc']);
    await press('tab-week');
    await press('tab-today');
    await wait(10_000);
    expect(toasts()).toHaveLength(0);
    expect(said(words)).toBe(1);
    expect(asked).toEqual(['abc']);
  });

  it('Shell opens Today and says nothing for an open task', async () => {
    await start();
    await press('tab-week');

    await phone.open(TAP);

    expect(screen.getByRole('tab', { name: 'Today' })).toBeSelected();
    expect(toasts()).toHaveLength(0);
  });
});

describe('Shell after a second tap', () => {
  it('Shell answers only for the later of two different reminders tapped in a row', async () => {
    let answerFirst: (state: 'gone') => void = () => undefined;
    services.reminders.taskState = (id) =>
      id === 'abc'
        ? new Promise((resolve) => (answerFirst = resolve))
        : Promise.resolve('done' as const);
    await start();
    await phone.open(TAP);
    await phone.open('dailybacklog://today?task=def');

    await act(async () => answerFirst('gone'));

    expect(screen.getByText(alreadyDone)).toBeTruthy();
    expect(screen.queryByText(taskGone)).toBeNull();
    expect(said(taskGone)).toBe(0);
  });

  it('Shell says it again for a second tap on the same reminder', async () => {
    services.reminders.taskState = async () => 'done';
    await start();
    await phone.open(TAP);
    await wait(10_000);

    await phone.open(TAP);

    expect(said(alreadyDone)).toBe(2);
  });
});

describe('Shell after a tapped reminder, over a sheet or with no answer', () => {
  it('Shell keeps a sheet with unsaved text and says it over the sheet', async () => {
    services.reminders.taskState = async () => 'gone';
    await start();
    await openSheet({ k: 'add' });
    await press('type-add');

    await phone.open(TAP);

    expect(heading('sheet add')).toBeTruthy();
    expect(screen.getByText('typed in add')).toBeTruthy();
    expect(screen.getByText(taskGone)).toBeTruthy();
  });

  it('Shell says nothing when the task cannot be looked up', async () => {
    services.reminders.taskState = async () => {
      throw new Error('broken');
    };
    await start();

    await phone.open(TAP);

    expect(toasts()).toHaveLength(0);
  });
});

describe('Shell while the reminders are behind', () => {
  it('Shell shows the line until they are right again, and says it once', async () => {
    await start();
    await behind(true);
    await wait(BEHIND_AFTER_MS);
    await press('tab-week');
    await openSheet({ k: 'add' });

    expect(screen.getByText(notUpToDate, { includeHiddenElements: true })).toBeTruthy();
    expect(said(notUpToDate)).toBe(1);

    await behind(false);
    expect(notice()).toBeNull();
  });

  it('Shell shows nothing for a failure that is over in a moment', async () => {
    services.publisher.behind = true;
    await start();
    await wait(BEHIND_AFTER_MS - 1);
    expect(notice()).toBeNull();

    await behind(false);
    await wait(BEHIND_AFTER_MS);

    expect(notice()).toBeNull();
    expect(said(notUpToDate)).toBe(0);
  });
});

describe('Shell toast beside the line', () => {
  it.each([
    [390, 'a tab bar', 60 + 40 + 21],
    [1280, 'columns', 40 + 21],
  ])('Shell at %i wide, with %s, keeps the toast above the line', async (width, _, bottom) => {
    mockWindow = { ...mockWindow, width };
    services.reminders.taskState = async () => 'done';
    await start();
    if (width < 1200) {
      await fireEvent(screen.getByTestId('tab-bar'), 'layout', {
        nativeEvent: { layout: { height: 60 } },
      });
    }
    await behind(true);
    await wait(BEHIND_AFTER_MS);
    await fireEvent(screen.getByTestId('reminder-notice'), 'layout', {
      nativeEvent: { layout: { height: 40 } },
    });

    await phone.open(TAP);

    expect(styleOf('toast').bottom).toBe(bottom);
  });
});
