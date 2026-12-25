import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import { dayOf } from '../../../src/domain/dates';
import { Root } from '../../../src/ui/Root';
import { FakeServices, task, taskId } from '../fakes/fakeServices';
import { fakePhone } from '../fakes/phone';
import { motion, resetMotion } from '../reanimatedMock';
import { wait } from '../components/support';
import { heading, modal, openSheet, press, say, sheetsOpen, toasts } from '../fakes/shell';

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

describe('Shell links', () => {
  it('Shell opens the link that started the app', async () => {
    phone = fakePhone('dailybacklog://backlog');

    await start();

    expect(screen.getByRole('tab', { name: 'Backlog' })).toBeSelected();
  });

  it('Shell opens a review from the link that started it', async () => {
    phone = fakePhone('dailybacklog://review?day=2026-12-23');

    await start();

    expect(heading('sheet review')).toBeTruthy();
  });
});

describe('Shell links while the app runs', () => {
  it('Shell follows links while it runs, the same one twice too', async () => {
    await start();
    await phone.open('dailybacklog://backlog');
    await press('tab-week');

    await phone.open('dailybacklog://backlog');
    expect(screen.getByRole('tab', { name: 'Backlog' })).toBeSelected();
    await phone.open('dailybacklog://setup');
    expect(heading('sheet connect')).toBeTruthy();
    await phone.open('dailybacklog://today');

    expect(sheetsOpen()).toBe(0);
    expect(screen.getByRole('tab', { name: 'Today' })).toBeSelected();
  });

  it('Shell keeps a link that arrives while the app is still starting', async () => {
    let finish: (value: FakeServices) => void = () => undefined;
    await render(<Root open={() => new Promise<FakeServices>((done) => (finish = done))} />);

    await phone.open('dailybacklog://backlog');
    await act(async () => finish(services));

    expect(screen.getByRole('tab', { name: 'Backlog' })).toBeSelected();
  });
});

describe('Shell with live data', () => {
  it('Shell shows a change in the store without a reload, reading once per change', async () => {
    await start();
    await press('tab-backlog');
    const before = services.store.reads;

    await act(async () => services.store.change([task(1), task(2)]));

    expect(screen.getByText('stand-in backlog 2')).toBeTruthy();
    expect(services.store.reads).toBe(before + 1);
  });

  it('Shell closes a sheet whose task is deleted, and never shows one for a missing task', async () => {
    const taskSheet = { k: 'task', id: taskId(1) } as const;
    services.store.tasks = [task(1)];
    await start();
    await press('add-task');
    await openSheet(taskSheet);
    expect(heading('sheet task')).toBeTruthy();

    await act(async () => services.store.change([]));
    expect(heading('sheet task')).toBeNull();
    expect(heading('sheet add')).toBeTruthy();
    await openSheet(taskSheet);

    expect(heading('sheet task')).toBeNull();
    expect(sheetsOpen()).toBe(1);
  });
});

describe('Shell at midnight', () => {
  it('Shell changes the day at midnight', async () => {
    services.clock.set(dayOf(2026, 12, 24), 23, 59, 59_000);
    await start();
    await press('tab-week');

    services.clock.set(dayOf(2026, 12, 25), 0, 0);
    await wait(1000);

    expect(screen.getByText('stand-in week 2026-12-25')).toBeTruthy();
  });
});

describe('Shell toast', () => {
  it('Shell shows one toast at a time and hides it after its time', async () => {
    await start();

    await say('First');
    await say('Second');

    expect(toasts()).toHaveLength(1);
    expect(screen.getByText('Second')).toBeTruthy();
    await wait(2600);
    expect(toasts()).toHaveLength(0);
  });

  it('Shell moves a toast into the sheet and back without announcing it again', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    announce.mockClear();
    await start();
    await say('Saved');

    await openSheet({ k: 'settings' });
    expect(toasts()).toHaveLength(1);
    await press('sheet-close');

    expect(toasts()).toHaveLength(1);
    expect(announce).toHaveBeenCalledTimes(1);
  });
});

describe('Shell with reduced motion', () => {
  it('Shell follows the setting while it runs', async () => {
    await start();
    await press('add-task');
    expect(modal()?.props.animationType).toBe('fade');

    motion.reduced = true;
    await phone.appState('active');

    expect(modal()?.props.animationType).toBe('none');
  });
});
