/** The native module's ports (LLD §13.1). Picture tools arrive with character packs. */
import type { AlarmPlan, ReminderStatus } from '../domain/alarmPlan';
import type { Sound } from '../domain/character';
import type { Clock24, Day } from '../domain/dates';
import type { CharacterState } from '../domain/task';
import type { WidgetSnapshot } from '../domain/widgetSnapshot';

export interface RecordedAction {
  id: string;
  seq: number;
  kind: 'complete' | 'reopen' | 'snooze' | 'tomorrow';
  taskId: string;
  at: number;
  tapDay: Day;
  from: 'notification' | 'widget';
}

export interface PublishPayload {
  storeSeq: number;
  seenActionSeq: number;
  ackActionIds: string[];
  alarms: AlarmPlan[];
  quietPast: boolean;
  alarmStyle: 'alarmClock' | 'whileIdle';
  snapshot: WidgetSnapshot;
  /** A state missing from `byState` uses the phone's default sound. */
  sounds: { on: boolean; packId: string; byState: Partial<Record<CharacterState, Sound>> };
}

export interface NativeBridge {
  readActions(): Promise<{ seq: number; actions: RecordedAction[] }>;
  /** Rejects with code `ERR_BAD_PAYLOAD` if the payload cannot be read: nothing is changed. */
  publish(p: PublishPayload): Promise<{ result: 'ok' | 'newer_actions' | 'older_store' }>;
  onActionsRecorded(cb: () => void): () => void;
}

export interface ReminderSystem {
  status(): Promise<ReminderStatus>;
  openSettings(w: string): Promise<void>;
  /** Rejects with code `ERR_BAD_PAYLOAD` if the plan cannot be read. */
  scheduleTest(a: AlarmPlan): Promise<void>;
}

export interface WidgetHost {
  requestPin(): Promise<boolean>;
}

export interface SavedSound {
  file: string;
  hash: string;
  type: 'mp3' | 'm4a' | 'ogg' | 'wav';
  bytes: number;
  durationMs: number;
}

export interface SoundTools {
  save(
    uri: string,
    folder: string,
  ): Promise<SavedSound | { problem: 'not_audio' | 'too_large' | 'too_long' }>;
  play(s: Sound): Promise<{ muted: boolean }>;
  stop(): Promise<void>;
}

export interface SystemDialogs {
  pickDate(start: Day | null, min: Day | null): Promise<Day | null>;
  pickTime(start: Clock24 | null): Promise<Clock24 | null>;
}

export interface IdPort {
  /** A UUID. */
  newId(): string;
}
