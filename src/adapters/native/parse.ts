/** Hand-written checks of what the native module answers. */
import type { ReminderStatus } from '../../domain/alarmPlan';
import { parseDay } from '../../domain/dates';
import type { RecordedAction, SavedSound } from '../../ports/native';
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
  return {
    file: text(fields, 'file'),
    hash: text(fields, 'hash'),
    type: oneOf(fields, 'type', ['mp3', 'm4a', 'ogg', 'wav']),
    bytes: count(fields, 'bytes'),
    durationMs: count(fields, 'durationMs'),
  };
}

export const parsePlayed = (json: string) => ({ muted: flag(answer(json), 'muted') });
