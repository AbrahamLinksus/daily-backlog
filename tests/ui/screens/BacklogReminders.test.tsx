/** The Backlog's "Reminder at" line and the Reminders switch. */
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, screen } from '@testing-library/react-native';

import { followMotion, wait } from '../components/support';
import { FakeServices, task } from '../fakes/fakeServices';
import { fakePhone } from '../fakes/phone';
import { resetMotion } from '../reanimatedMock';
import { show } from './backlogSupport';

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

beforeEach(() => {
  jest.useFakeTimers();
  resetMotion();
  followMotion();
  fakePhone();
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

function snoozed(remindersOn: boolean): FakeServices {
  const services = new FakeServices();
  services.store.tasks = [task(1, { snoozedUntil: 30_000 })];
  services.store.settings.remindersOn = remindersOn;
  return services;
}

const line = () => screen.queryByText(/Reminder at/);

async function switchTo(services: FakeServices, on: boolean) {
  await act(async () => {
    services.store.settings.remindersOn = on;
    services.store.change(services.store.tasks);
  });
  await wait(0);
}

describe('BacklogScreen and the Reminders switch', () => {
  it.each([
    [true, 'shows'],
    [false, 'hides'],
  ])('BacklogScreen with reminders on = %s %s the reminder time', async (on) => {
    await show(snoozed(on));

    expect(line() !== null).toBe(on);
  });

  it('BacklogScreen follows the switch while it is open', async () => {
    const services = snoozed(true);
    await show(services);

    await switchTo(services, false);
    expect(line()).toBeNull();
    await switchTo(services, true);

    expect(line()).not.toBeNull();
  });

  it.each(['remindersOn', 'gaveUpOn'])(
    'BacklogScreen shows no reminder time while %s is not read',
    async (unread) => {
      const services = snoozed(true);
      const read = services.store.setting;
      services.store.setting = (key) => (key === unread ? new Promise(() => undefined) : read(key));

      await show(services);

      expect(screen.getByRole('checkbox', { name: 'Task 1' })).toBeTruthy();
      expect(line()).toBeNull();
    },
  );
});
