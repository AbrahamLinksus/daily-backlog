/** Reminder types (LLD §6.1). */
import type { Clock24 } from './dates';

/** `wall` is 'YYYY-MM-DDTHH:MM' in the phone's zone. */
export type AlarmWhen = { wall: string } | { epochMs: number };

export interface AlarmPlan {
  id: string;
  kind: 'task' | 'snooze' | 'morning' | 'evening' | 'test';
  taskId: string | null;
  when: AlarmWhen;
  title: string;
  text: string;
  openUrl: string;
  buttons: { done: string; snooze: string; tomorrow: string } | null;
  /** Used by the Tomorrow button. */
  taskTime: Clock24 | null;
}

export interface ReminderStatus {
  notifications: boolean;
  channelOn: boolean;
  exactAlarms: boolean;
  batteryUnrestricted: boolean;
}
