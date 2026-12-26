import type { AlarmPlan } from '../../src/domain/alarmPlan';
import { clockOf, dayOf, type Now } from '../../src/domain/dates';
import type { ClockPort } from '../../src/ports/clock';
import type { LogEntry, Logger } from '../../src/ports/logger';
import type { IdPort, ReminderSystem, SavedSound, SoundTools } from '../../src/ports/native';
import type { SyncRequester } from '../../src/services/taskActions';

export class FakeClock implements ClockPort {
  value: Now = { ms: 1000, day: dayOf(2026, 12, 24), time: clockOf(14, 10) };

  now(): Now {
    return this.value;
  }
}

export class FakeLogger implements Logger {
  readonly lines: LogEntry[] = [];
  private readonly listeners = new Set<() => void>();

  log(event: string, data: LogEntry['data'] = {}): void {
    this.lines.push({ at: 1, event, data });
    this.listeners.forEach((listener) => listener());
  }

  entries(): LogEntry[] {
    return this.lines;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
}

export class FakeSoundTools implements SoundTools {
  answer: SavedSound | { problem: 'too_long' } = { problem: 'too_long' };

  async save() {
    return this.answer;
  }

  async play() {
    return { muted: false };
  }

  async stop() {
    return false;
  }
}

/** A UUID-shaped id that counts up from 101. */
export class FakeIds implements IdPort {
  private last = 100;

  newId(): string {
    this.last += 1;
    return `00000000-0000-4000-8000-000000000${this.last}`;
  }
}

export class FakeSync implements SyncRequester {
  asked = 0;
  private waiting: (() => void)[] = [];

  afterChange(): void {
    this.asked += 1;
    this.waiting.splice(0).forEach((resolve) => resolve());
  }

  /** Resolves once `count` changes have been published and passed on. */
  async reached(count: number): Promise<void> {
    while (this.asked < count) await new Promise<void>((resolve) => this.waiting.push(resolve));
  }
}

export class FakeReminderSystem implements ReminderSystem {
  readonly opened: string[] = [];
  readonly tests: AlarmPlan[] = [];

  async status() {
    return {
      notifications: true,
      channelOn: true,
      exactAlarms: true,
      batteryUnrestricted: false,
    };
  }

  async openSettings(page: string) {
    this.opened.push(page);
  }

  async scheduleTest(a: AlarmPlan) {
    this.tests.push(a);
  }
}
