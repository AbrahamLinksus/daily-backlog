import type { AlarmPlan } from '../../domain/alarmPlan';
import type { ReminderSystem } from '../../ports/native';
import { toPayload, type NativeModuleApi } from './nativeModule';
import { parseStatus } from './parse';

export class ExpoReminderSystem implements ReminderSystem {
  constructor(private readonly native: NativeModuleApi) {}

  async status() {
    return parseStatus(await this.native.status());
  }

  openSettings(page: string): Promise<void> {
    return this.native.openSettings(page);
  }

  scheduleTest(a: AlarmPlan): Promise<void> {
    return this.native.scheduleTest(toPayload(a));
  }
}
