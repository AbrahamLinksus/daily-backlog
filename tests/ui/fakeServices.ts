import type { Services } from '../../src/ui/services';

export class FakeServices implements Services {
  reminders: Services['reminders'] = {
    status: async () => ({
      notifications: true,
      channelOn: true,
      exactAlarms: true,
      batteryUnrestricted: true,
    }),
    open: async () => undefined,
  };
}
