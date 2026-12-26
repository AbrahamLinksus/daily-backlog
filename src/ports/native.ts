/** The native module's ports (LLD §13.1). */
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
  /** Whether the launcher can add the widget for the app. False on any failure; never rejects. */
  canPin(): Promise<boolean>;
  /** True if the launcher took the request and now asks the owner; false if it cannot. */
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
  /** True if a sound was still playing. */
  stop(): Promise<boolean>;
}

export interface PictureReport {
  cutOff: boolean;
  /** False for a picture without a see-through background: it shows as a rectangle. */
  seeThrough: boolean;
  animated: boolean;
}

/** Paths are relative to the app's private folder. A still picture is its own `stillFile`. */
export interface SavedPicture {
  file: string;
  stillFile: string;
  width: number;
  height: number;
  animated: boolean;
}

export interface ImportedPack {
  name: string;
  pictures: Partial<Record<CharacterState, SavedPicture & { mirror: boolean }>>;
  sounds: Partial<Record<CharacterState, SavedSound>>;
  soundsDropped: number;
}

/**
 * What goes into a pack file; a domain `Pack` is one. Each `file` is a stored picture or sound,
 * relative to the app's private folder.
 */
export interface PackManifest {
  name: string;
  pictures: Partial<Record<CharacterState, { file: string; mirror: boolean }>>;
  sounds: Partial<Record<CharacterState, { file: string }>>;
}

export interface PictureTools {
  /** Rejects with `PictureRejectedError`. */
  inspect(uri: string): Promise<PictureReport>;
  /** Stores into `folder`, `packs/<packId>`. Rejects with `PictureRejectedError`. */
  save(uri: string, folder: string, name: string): Promise<SavedPicture>;
  /**
   * Fills the new folder `packs/<packId>`; `uri` is a chosen file or a name from
   * `includedPacks`. Rejects with `NotAPackError`, and leaves nothing behind.
   */
  importPack(uri: string, folder: string): Promise<ImportedPack>;
  /**
   * Writes the pack as `fileName` into the chosen folder `folderUri`, without replacing a file
   * there. Rejects if it cannot, and leaves no file that looks like a whole pack.
   */
  exportPack(manifest: PackManifest, folderUri: string, fileName: string): Promise<void>;
  /** The names of the pack files that came with the app. */
  includedPacks(): Promise<string[]>;
}

export interface SystemDialogs {
  pickDate(start: Day | null, min: Day | null): Promise<Day | null>;
  pickTime(start: Clock24 | null): Promise<Clock24 | null>;
}

export interface IdPort {
  /** A UUID. */
  newId(): string;
}
