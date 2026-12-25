import { expect, it } from '@jest/globals';

import { ReminderSetup } from '../../src/services/reminders';

it('ReminderSetup asks the phone and opens its pages', async () => {
  const opened: string[] = [];
  const status = {
    notifications: true,
    channelOn: true,
    exactAlarms: true,
    batteryUnrestricted: false,
  };
  const setup = new ReminderSetup({
    status: async () => status,
    openSettings: async (page) => void opened.push(page),
    scheduleTest: async () => undefined,
  });

  await setup.open('battery');

  expect(await setup.status()).toEqual(status);
  expect(opened).toEqual(['battery']);
});
