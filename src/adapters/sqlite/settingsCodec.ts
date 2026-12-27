/** Settings as JSON text. A missing or unreadable value gives the default. */
import { parseClock24, parseDay, type Clock24, type Day } from '../../domain/dates';
import type { Settings, SyncState } from '../../domain/settings';

interface Field<T> {
  fallback: T;
  accepts(value: unknown): boolean;
}

const field = <T>(fallback: T, accepts: (value: unknown) => boolean): Field<T> => ({
  fallback,
  accepts,
});

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;
const isText = (value: unknown): boolean => typeof value === 'string';
const isFlag = (value: unknown): boolean => typeof value === 'boolean';
const isDay = (value: unknown): boolean => typeof value === 'string' && parseDay(value) !== null;
const isClock = (value: unknown): boolean =>
  typeof value === 'string' && parseClock24(value) !== null;
const orNull =
  (accepts: (value: unknown) => boolean) =>
  (value: unknown): boolean =>
    value === null || accepts(value);

const isBackup = (value: unknown): boolean =>
  isObject(value) && isDay(value.day) && isFlag(value.ok);

/** The member each kind of sync state carries, with its type. */
const SYNC_MEMBERS: Record<SyncState['kind'], [string, 'number' | 'string'] | null> = {
  not_connected: null,
  ok: ['at', 'number'],
  offline: ['since', 'number'],
  no_access: null,
  missing_column: ['name', 'string'],
  busy: ['until', 'number'],
  ask_empty: ['count', 'number'],
  read_failed: null,
};

function isSync(value: unknown): boolean {
  if (!isObject(value) || typeof value.kind !== 'string') return false;
  if (!Object.hasOwn(SYNC_MEMBERS, value.kind)) return false;
  const member = SYNC_MEMBERS[value.kind as SyncState['kind']];
  return member === null || typeof value[member[0]] === member[1];
}

const FIELDS: { [K in keyof Settings]: Field<Settings[K]> } = {
  morning: field('08:00' as Clock24, isClock),
  evening: field('21:00' as Clock24, isClock),
  remindersOn: field(true, isFlag),
  hideNamesOnWidget: field(false, isFlag),
  characterSoundsOn: field(true, isFlag),
  selectedPackId: field('crew', isText),
  gaveUpOn: field<Day | null>(null, orNull(isDay)),
  dataSourceId: field<string | null>(null, orNull(isText)),
  databaseName: field<string | null>(null, orNull(isText)),
  backupFolderUri: field<string | null>(null, orNull(isText)),
  lastBackup: field<Settings['lastBackup']>(null, orNull(isBackup)),
  sync: field<SyncState>({ kind: 'not_connected' }, isSync),
};

export function decodeSetting<K extends keyof Settings>(
  key: K,
  json: string | undefined,
): Settings[K] {
  const { fallback, accepts } = FIELDS[key];
  if (json === undefined) return fallback;
  try {
    const value: unknown = JSON.parse(json);
    return accepts(value) ? (value as Settings[K]) : fallback;
  } catch {
    return fallback;
  }
}
