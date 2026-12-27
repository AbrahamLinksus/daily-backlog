/** Between the sync columns of a `tasks` row and a record. `base_json` is an `Agreed` (D-86). */
import { parseClock24, parseDay } from '../../domain/dates';
import { StoreDataError } from '../../domain/errors';
import { COLUMNS, type Agreed, type RemoteFields } from '../../domain/sync/mapping';
import type { SqlValue } from '../../ports/sql';
import type { SyncRecord } from '../../ports/store';
import { int, optional, parsed, text, type Row } from './rowFields';

const isObject = (value: unknown): value is Row =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isText = (value: unknown): boolean => typeof value === 'string';

function fitsColumn(value: unknown, type: string): boolean {
  if (type === 'checkbox') return typeof value === 'boolean';
  if (type === 'date') return value === null || isText(value);
  return isText(value);
}

const isFields = (value: unknown): value is RemoteFields =>
  isObject(value) &&
  Object.entries(COLUMNS).every(([column, { type }]) => fitsColumn(value[column], type));

const orNull = (value: unknown, parse: (value: string) => unknown): boolean =>
  value === null || (typeof value === 'string' && parse(value) !== null);

const isAgreed = (value: unknown): value is Agreed =>
  isObject(value) &&
  isFields(value.fields) &&
  orNull(value.day, parseDay) &&
  orNull(value.time, parseClock24);

function json(value: string): unknown {
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

const agreed = parsed((value): Agreed | null => {
  const read = json(value);
  return isAgreed(read) ? read : null;
});

export function toSyncRecord(row: Row): SyncRecord {
  const edited = optional(row, 'remote_edited_at', text);
  const remoteEditedAt = edited === null ? null : Date.parse(edited);
  if (Number.isNaN(remoteEditedAt)) {
    throw new StoreDataError('Unexpected value in column remote_edited_at.');
  }
  return {
    base: optional(row, 'base_json', agreed),
    remoteEditedAt,
    missingSince: optional(row, 'missing_since', int),
  };
}

/** `base_json`, `remote_edited_at` and `missing_since`, in that order. */
export function toSyncColumns(r: SyncRecord): SqlValue[] {
  return [
    r.base === null ? null : JSON.stringify(r.base),
    r.remoteEditedAt === null ? null : new Date(r.remoteEditedAt).toISOString(),
    r.missingSince,
  ];
}
