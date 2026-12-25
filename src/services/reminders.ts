/** The permissions behind the reminders (LLD §6.1). The test reminder comes with the checklist. */
import type { ReminderStatus } from '../domain/alarmPlan';
import type { ReminderSystem } from '../ports/native';

export class ReminderSetup {
  constructor(private readonly system: ReminderSystem) {}

  status(): Promise<ReminderStatus> {
    return this.system.status();
  }

  open(page: 'notifications' | 'channel' | 'exactAlarms' | 'battery'): Promise<void> {
    return this.system.openSettings(page);
  }
}
