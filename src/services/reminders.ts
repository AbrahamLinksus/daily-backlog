/** The permissions, settings and test behind the reminders (LLD §6.1). */
import { testAlarm, type ReminderStatus, type TappedTask } from '../domain/alarmPlan';
import type { Clock24 } from '../domain/dates';
import { StoreBusyError } from '../domain/errors';
import type { Settings } from '../domain/settings';
import { saveFailedText, toastText } from '../domain/text';
import type { ClockPort } from '../ports/clock';
import type { ReminderSystem } from '../ports/native';
import type { TaskStore } from '../ports/store';
import type { ActionDrain } from './drain';
import type { Publisher } from './publisher';
import type { Outcome } from './taskActions';

interface ReminderSetupDeps {
  system: ReminderSystem;
  store: TaskStore;
  drain: Pick<ActionDrain, 'drain'>;
  publisher: Pick<Publisher, 'publish'>;
  clock: ClockPort;
}

export class ReminderSetup {
  constructor(private readonly d: ReminderSetupDeps) {}

  status(): Promise<ReminderStatus> {
    return this.d.system.status();
  }

  open(page: 'notifications' | 'channel' | 'exactAlarms' | 'battery'): Promise<void> {
    return this.d.system.openSettings(page);
  }

  /** Arrives 10 seconds later, also with reminders switched off. Rejects if it could not be set. */
  sendTest(): Promise<void> {
    return this.d.system.scheduleTest(testAlarm(this.d.clock.now()));
  }

  /** `quietPast`: a new time already past today must not ring now. */
  setTime(which: 'morning' | 'evening', time: Clock24): Promise<Outcome> {
    return this.save(which, time, { quietPast: true });
  }

  setRemindersOn(on: boolean): Promise<Outcome> {
    return this.save('remindersOn', on, { quietPast: on });
  }

  setCharacterSoundsOn(on: boolean): Promise<Outcome> {
    return this.save('characterSoundsOn', on);
  }

  setHideNamesOnWidget(on: boolean): Promise<Outcome> {
    return this.save('hideNamesOnWidget', on);
  }

  /** What became of a tapped reminder's task. Taps recorded before count first (D-61). */
  async taskState(taskId: string): Promise<TappedTask> {
    try {
      await this.d.drain.drain();
    } catch {
      // The store as it is must do. The publish on coming to the front logs what failed.
    }
    const task = (await this.d.store.all()).find((t) => t.id === taskId);
    if (!task) return 'gone';
    return task.done ? 'done' : 'open';
  }

  /** The answer does not wait for the publish, which may be slow and never rejects. */
  private async save<K extends keyof Settings>(
    key: K,
    value: Settings[K],
    publish: { quietPast?: boolean } = {},
  ): Promise<Outcome> {
    try {
      await this.d.store.mutate((tx) => tx.setSetting(key, value));
    } catch (error) {
      if (error instanceof StoreBusyError) return { task: null, message: saveFailedText };
      throw error;
    }
    void this.d.publisher.publish(publish);
    return { task: null, message: toastText.saved };
  }
}
