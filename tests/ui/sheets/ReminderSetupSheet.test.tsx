import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import type { ReminderStatus } from '../../../src/domain/alarmPlan';
import { ReminderSetupSheet } from '../../../src/ui/sheets/ReminderSetupSheet';
import { styleOf, wait } from '../components/support';
import { fakePhone } from '../fakes/phone';
import { FakeServices } from '../fakes/fakeServices';
import { draw } from './charactersSetup';

let mockWindow = { width: 390, height: 844, scale: 2, fontScale: 1 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockWindow,
}));

type Mocks = typeof import('../reanimatedMock');
jest.mock(
  'react-native-reanimated',
  () => jest.requireActual<Mocks>('../reanimatedMock').reanimated,
);

const ALL_ON: ReminderStatus = {
  notifications: true,
  channelOn: true,
  exactAlarms: true,
  batteryUnrestricted: true,
};
const ALL_OFF: ReminderStatus = {
  notifications: false,
  channelOn: false,
  exactAlarms: false,
  batteryUnrestricted: false,
};
const PAGES = ['notifications', 'channel', 'exactAlarms', 'battery'] as const;
const CHECK_FAILED = "These settings couldn't be checked. Try again.";

let phone: ReturnType<typeof fakePhone>;

beforeEach(() => {
  mockWindow = { width: 390, height: 844, scale: 2, fontScale: 1 };
  jest.useFakeTimers();
  phone = fakePhone();
  jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

async function open(status: () => Promise<ReminderStatus> = async () => ALL_ON) {
  const services = new FakeServices();
  services.reminders.status = jest.fn(status);
  services.reminders.open = jest.fn(async () => undefined);
  services.reminders.sendTest = jest.fn(async () => undefined);
  await draw(<ReminderSetupSheet />, services);
  await wait(0);
  return services;
}

const back = async () => {
  await phone.appState('background');
  await phone.appState('active');
  await wait(0);
};

describe('ReminderSetupSheet rows', () => {
  it('ReminderSetupSheet with everything allowed reads four rows as On', async () => {
    await open();

    expect(screen.getAllByText('On')).toHaveLength(4);
    expect(screen.queryByText('Turn on')).toBeNull();
    expect(screen.getByLabelText('Notifications, Lets reminders show, On')).toBeTruthy();
    expect(
      screen.getByLabelText('No battery limit, Android does not hold reminders back, On'),
    ).toBeTruthy();
    expect(screen.getByText(/If you force-stop the app/)).toBeTruthy();
  });

  it.each(PAGES)('ReminderSetupSheet Turn on of %s opens its Android page', async (page) => {
    const services = await open(async () => ALL_OFF);

    await fireEvent.press(screen.getByTestId(`setup-turn-on-${page}`));

    expect(services.reminders.open).toHaveBeenCalledWith(page);
    expect(screen.queryByText('On')).toBeNull();
  });

  it.each([
    [1, 'row'],
    [2, 'column'],
  ])('ReminderSetupSheet at text scale %s lays a row out as a %s', async (fontScale, direction) => {
    mockWindow = { width: 320, height: 640, scale: 2, fontScale };

    await open(async () => ALL_OFF);

    expect(styleOf('setup-row-battery').flexDirection).toBe(direction);
  });
});

describe('ReminderSetupSheet which answer feeds which row', () => {
  it.each([
    ['notifications', 'Notifications'],
    ['channelOn', 'Reminder types'],
    ['exactAlarms', 'On-time reminders'],
    ['batteryUnrestricted', 'No battery limit'],
  ])('ReminderSetupSheet with only %s off asks to turn on %s', async (key, name) => {
    await open(async () => ({ ...ALL_ON, [key]: false }));

    expect(screen.getByRole('button', { name: `Turn on, ${name}` })).toBeTruthy();
    expect(screen.getAllByText('Turn on')).toHaveLength(1);
    expect(screen.getAllByText('On')).toHaveLength(3);
  });
});

describe('ReminderSetupSheet rows that need attention', () => {
  it('ReminderSetupSheet says when reminder types are turned off', async () => {
    await open(async () => ({ ...ALL_ON, channelOn: false }));

    expect(screen.getByText("Some reminders are turned off in Android's settings")).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Turn on, Reminder types' })).toBeTruthy();
  });

  it('ReminderSetupSheet says so when a settings page will not open', async () => {
    const services = await open(async () => ALL_OFF);
    services.reminders.open = async () => {
      throw new Error('no page');
    };

    await fireEvent.press(screen.getByTestId('setup-turn-on-battery'));

    expect(screen.getByText(CHECK_FAILED)).toBeTruthy();
    expect(screen.getByLabelText(new RegExp(`^No battery limit, .*${CHECK_FAILED}$`))).toBeTruthy();
  });

  it('ReminderSetupSheet drops a row error once the row is On', async () => {
    let status = ALL_OFF;
    const services = await open(async () => status);
    services.reminders.open = async () => {
      throw new Error('no page');
    };
    await fireEvent.press(screen.getByTestId('setup-turn-on-battery'));
    status = ALL_ON;

    await back();

    expect(screen.queryByText(CHECK_FAILED)).toBeNull();
    expect(screen.getAllByText('On')).toHaveLength(4);
  });
});

describe('ReminderSetupSheet reading the phone', () => {
  it('ReminderSetupSheet reads the rows again on return from Android', async () => {
    let status = ALL_OFF;
    const services = await open(async () => status);
    status = ALL_ON;

    await back();

    expect(services.reminders.status).toHaveBeenCalledTimes(2);
    expect(screen.getAllByText('On')).toHaveLength(4);
  });

  it('ReminderSetupSheet shows no old On while a return is being read', async () => {
    const services = await open();
    services.reminders.status = () => new Promise(() => undefined);

    await back();

    expect(screen.queryByText('On')).toBeNull();
    await wait(10_000);
    expect(screen.getByText(CHECK_FAILED)).toBeTruthy();
  });
});

describe('ReminderSetupSheet when the phone cannot be read', () => {
  it('ReminderSetupSheet with no answer says so and never On', async () => {
    await open(() => new Promise(() => undefined));
    expect(screen.queryByText('On')).toBeNull();

    await wait(10_000);

    expect(screen.getByText(CHECK_FAILED)).toBeTruthy();
    expect(screen.queryByText('On')).toBeNull();
  });

  it('ReminderSetupSheet Try again reads the phone once more after a failure', async () => {
    const services = await open(async () => {
      throw new Error('broken');
    });
    expect(screen.getByText(CHECK_FAILED)).toBeTruthy();
    services.reminders.status = async () => ALL_ON;

    await fireEvent.press(screen.getByTestId('setup-retry'));
    await wait(0);

    expect(screen.getAllByText('On')).toHaveLength(4);
  });
});

describe('ReminderSetupSheet test reminder', () => {
  it('ReminderSetupSheet double tap sends one test and says when it arrives', async () => {
    const services = await open();

    await fireEvent.press(screen.getByTestId('setup-test'));
    await fireEvent.press(screen.getByTestId('setup-test'));

    expect(services.reminders.sendTest).toHaveBeenCalledTimes(1);
    expect(screen.getByText('It arrives in 10 seconds.')).toBeTruthy();
    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledWith(
      'It arrives in 10 seconds.',
    );
  });

  it('ReminderSetupSheet says so when the test cannot be set', async () => {
    const services = await open();
    services.reminders.sendTest = async () => {
      throw new Error('broken');
    };

    await fireEvent.press(screen.getByTestId('setup-test'));

    expect(screen.getByText("The test reminder couldn't be set. Try again.")).toBeTruthy();
    expect(screen.queryByText('It arrives in 10 seconds.')).toBeNull();
  });
});

const SENT = 'It arrives in 10 seconds.';
const TURNED_OFF = "Some reminders are turned off in Android's settings";

const sendTest = async () => {
  await fireEvent.press(screen.getByTestId('setup-test'));
  await wait(0);
};

describe('ReminderSetupSheet test reminder that may not show', () => {
  const failing = () => Promise.reject(new Error('broken'));
  const silent = () => new Promise<ReminderStatus>(() => undefined);

  it.each([
    ['notifications off', async () => ({ ...ALL_ON, notifications: false }), TURNED_OFF],
    ['a reminder type off', async () => ({ ...ALL_ON, channelOn: false }), TURNED_OFF],
    ['a failed check', failing, CHECK_FAILED],
    ['a silent check', silent, CHECK_FAILED],
  ])('ReminderSetupSheet with %s promises no test', async (_, status, said) => {
    const services = await open();
    services.reminders.status = status;

    await sendTest();
    await wait(10_000);

    expect(services.reminders.sendTest).toHaveBeenCalledTimes(1);
    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenLastCalledWith(said);
    expect(screen.queryByText(SENT)).toBeNull();
  });

  it('ReminderSetupSheet clears what it said about the test on a return', async () => {
    await open();
    await sendTest();
    expect(screen.getByText(SENT)).toBeTruthy();

    await back();

    expect(screen.queryByText(SENT)).toBeNull();
  });
});

describe('ReminderSetupSheet late, hung and closed', () => {
  it('ReminderSetupSheet drops an older answer that arrives after a newer one', async () => {
    let late: (status: ReminderStatus) => void = () => undefined;
    const services = await open(() => new Promise((resolve) => (late = resolve)));
    services.reminders.status = async () => ALL_OFF;
    await back();

    await act(async () => late(ALL_ON));

    expect(screen.queryByText('On')).toBeNull();
    expect(screen.getAllByText('Turn on')).toHaveLength(4);
  });

  it('ReminderSetupSheet gives up on a test that is never set', async () => {
    const services = await open();
    services.reminders.sendTest = () => new Promise(() => undefined);

    await sendTest();
    await wait(10_000);

    expect(screen.getByText("The test reminder couldn't be set. Try again.")).toBeTruthy();
  });

  it('ReminderSetupSheet leaves no app state listener behind', async () => {
    await open();
    expect(phone.states.size).toBeGreaterThan(0);

    await screen.unmount();

    expect(phone.states.size).toBe(0);
  });
});
