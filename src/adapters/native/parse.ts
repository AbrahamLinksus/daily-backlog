/** Hand-written checks of what the native module answers. */
import type { ReminderStatus } from '../../domain/alarmPlan';
import { parseClock24, parseDay, type Clock24, type Day } from '../../domain/dates';
import type { CharacterState } from '../../domain/task';
import type {
  ImportedPack,
  PictureReport,
  RecordedAction,
  SavedPicture,
  SavedSound,
} from '../../ports/native';
import { PAYLOAD_VERSION } from './nativeModule';

/** An answer that does not have the agreed shape. The message never quotes it. */
export class NativeDataError extends Error {
  override name = 'NativeDataError';
}

type Fields = Record<string, unknown>;

const bad = (what: string): never => {
  throw new NativeDataError(`unreadable ${what}`);
};

const object = (value: unknown, what: string): Fields =>
  typeof value === 'object' && value !== null ? (value as Fields) : bad(what);

const text = (from: Fields, key: string): string => {
  const value = from[key];
  return typeof value === 'string' ? value : bad(key);
};

const count = (from: Fields, key: string): number => {
  const value = from[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : bad(key);
};

const flag = (from: Fields, key: string): boolean => {
  const value = from[key];
  return typeof value === 'boolean' ? value : bad(key);
};

function oneOf<T extends string>(from: Fields, key: string, allowed: readonly T[]): T {
  const value = text(from, key);
  return allowed.find((item) => item === value) ?? bad(key);
}

function answer(json: string): Fields {
  const fields = object(JSON.parse(json), 'answer');
  return fields.version === PAYLOAD_VERSION ? fields : bad('version');
}

function action(value: unknown): RecordedAction {
  const from = object(value, 'action');
  return {
    id: text(from, 'id'),
    seq: count(from, 'seq'),
    kind: oneOf(from, 'kind', ['complete', 'reopen', 'snooze', 'tomorrow']),
    taskId: text(from, 'taskId'),
    at: count(from, 'at'),
    tapDay: parseDay(text(from, 'tapDay')) ?? bad('tapDay'),
    from: oneOf(from, 'from', ['notification', 'widget']),
  };
}

export function parseActions(json: string): { seq: number; actions: RecordedAction[] } {
  const fields = answer(json);
  const list = Array.isArray(fields.actions) ? fields.actions : bad('actions');
  return { seq: count(fields, 'seq'), actions: list.map(action) };
}

export function parsePublishResult(json: string) {
  const fields = answer(json);
  return { result: oneOf(fields, 'result', ['ok', 'newer_actions', 'older_store']) };
}

export function parseStatus(json: string): ReminderStatus {
  const fields = answer(json);
  return {
    notifications: flag(fields, 'notifications'),
    channelOn: flag(fields, 'channelOn'),
    exactAlarms: flag(fields, 'exactAlarms'),
    batteryUnrestricted: flag(fields, 'batteryUnrestricted'),
  };
}

export function parseSavedSound(
  json: string,
): SavedSound | { problem: 'not_audio' | 'too_large' | 'too_long' } {
  const fields = answer(json);
  if (fields.problem !== undefined) {
    return { problem: oneOf(fields, 'problem', ['not_audio', 'too_large', 'too_long']) };
  }
  return sound(fields);
}

function sound(fields: Fields): SavedSound {
  return {
    file: text(fields, 'file'),
    hash: text(fields, 'hash'),
    type: oneOf(fields, 'type', ['mp3', 'm4a', 'ogg', 'wav']),
    bytes: count(fields, 'bytes'),
    durationMs: count(fields, 'durationMs'),
  };
}

export const parsePlayed = (json: string) => ({ muted: flag(answer(json), 'muted') });

export const parseStopped = (json: string): boolean => flag(answer(json), 'playing');

const STATES: readonly CharacterState[] = [
  'nothing_done',
  'started',
  'over_halfway',
  'nearly_there',
  'all_done',
  'given_up',
];

function picture(fields: Fields): SavedPicture {
  return {
    file: text(fields, 'file'),
    stillFile: text(fields, 'stillFile'),
    width: count(fields, 'width'),
    height: count(fields, 'height'),
    animated: flag(fields, 'animated'),
  };
}

/** The entries of the states that are there. */
function byState<T>(value: unknown, what: string, read: (fields: Fields) => T) {
  const from = object(value, what);
  const found: Partial<Record<CharacterState, T>> = {};
  for (const state of STATES) {
    if (from[state] !== undefined) found[state] = read(object(from[state], what));
  }
  return found;
}

export function parsePictureReport(json: string): PictureReport {
  const fields = answer(json);
  return {
    cutOff: flag(fields, 'cutOff'),
    seeThrough: flag(fields, 'seeThrough'),
    animated: flag(fields, 'animated'),
  };
}

export const parseSavedPicture = (json: string): SavedPicture => picture(answer(json));

export function parseImportedPack(json: string): ImportedPack {
  const fields = answer(json);
  return {
    name: text(fields, 'name'),
    pictures: byState(fields.pictures, 'pictures', (from) => ({
      ...picture(from),
      mirror: flag(from, 'mirror'),
    })),
    sounds: byState(fields.sounds, 'sounds', sound),
    soundsDropped: count(fields, 'soundsDropped'),
  };
}

export function parseIncludedPacks(json: string): string[] {
  const { names } = answer(json);
  const list = Array.isArray(names) ? names : bad('names');
  return list.map((name: unknown) => (typeof name === 'string' ? name : bad('names')));
}

/** The chosen day or time of a dialog, null when nothing was chosen. */
function chosen<T>(json: string, read: (text: string) => T | null): T | null {
  const fields = answer(json);
  return fields.value === null ? null : (read(text(fields, 'value')) ?? bad('value'));
}

/** Whether the launcher can add the widget, or took the request to. */
export const parsePinned = (json: string): boolean => flag(answer(json), 'value');

export const parsePickedDay = (json: string): Day | null => chosen(json, parseDay);

export const parsePickedTime = (json: string): Clock24 | null => chosen(json, parseClock24);

export function parseFolderCheck(json: string): boolean {
  return flag(answer(json), 'usable');
}

export function parseFolderListing(json: string) {
  const from = answer(json);
  const files = Array.isArray(from.files) ? from.files : bad('files');
  return {
    complete: flag(from, 'complete'),
    files: files.map((value: unknown) => {
      const file = object(value, 'file');
      return { name: text(file, 'name'), uri: text(file, 'uri') };
    }),
  };
}

export const parseMadeFile = (json: string): string => text(answer(json), 'uri');

export const parseFileText = (json: string): string => text(answer(json), 'text');
