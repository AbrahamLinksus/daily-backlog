/** Which edit is newer (LLD §5.3 A). Content is compared first, time second. */
import { COLUMNS, type Column, type RemoteFields, type RemoteTask } from './mapping';

export interface LocalSide {
  /** The task as a row (`toFields`); null when it was deleted on the phone. */
  fields: RemoteFields | null;
  /** Time of the unsent change on the phone's clock; null when nothing is unsent. */
  changedAt: number | null;
  /** The unsent change sends every column: a restore (`outbox.full`). `fields` is `toFullFields`. */
  full?: boolean;
}

export type Decision = 'nothing' | 'settle' | 'take_remote' | 'send_local';

const MINUTE_MS = 60_000;
const TIMED = /T.*(Z|[+-]\d{2}:\d{2})$/;

const ALL = Object.keys(COLUMNS).filter((k): k is Column => k in COLUMNS);
/** The columns an update can send. The others always follow Notion. */
const EDITABLE = ALL.filter((column) => COLUMNS[column].sent === 'always');

const minuteOf = (ms: number): number => Math.floor(ms / MINUTE_MS);

/** Two texts for one minute are one value: Notion rewrites the times it is given. */
function sameValue(a: RemoteFields[Column], b: RemoteFields[Column]): boolean {
  if (a === b) return true;
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  return TIMED.test(a) && TIMED.test(b) && minuteOf(Date.parse(a)) === minuteOf(Date.parse(b));
}

/** The columns an update sends: those the app may change and that differ from Notion's row. */
export function changedColumns(local: RemoteFields, remote: RemoteFields): Column[] {
  return EDITABLE.filter((column) => !sameValue(local[column], remote[column]));
}

const sameRow = (a: RemoteFields, b: RemoteFields): boolean =>
  ALL.every((column) => sameValue(a[column], b[column]));

const unchanged = (base: RemoteFields | null, remote: RemoteFields): boolean =>
  base !== null && ALL.every((column) => base[column] === remote[column]);

/** Both sides differ: the later minute wins, and in the same minute the phone (D-13). */
const newer = (changedAt: number, remote: RemoteTask, skewMs: number): Decision =>
  minuteOf(changedAt + skewMs) >= minuteOf(remote.editedMs) ? 'send_local' : 'take_remote';

/**
 * `skewMs` is Notion's clock minus the phone's. A change in Notion to columns the app never sends
 * does not compete with the phone's change, unless that change is `full`: it is settled only when
 * all 12 columns are the same, and `base`, which can be from before the restore, is not used.
 */
export function reconcile(
  base: RemoteFields | null,
  local: LocalSide,
  remote: RemoteTask,
  skewMs: number,
): Decision {
  const { fields, changedAt, full } = local;
  if (changedAt === null) return unchanged(base, remote.fields) ? 'nothing' : 'take_remote';
  if (full && fields !== null) {
    return sameRow(fields, remote.fields) ? 'settle' : newer(changedAt, remote, skewMs);
  }
  if (base !== null && changedColumns(base, remote.fields).length === 0) return 'send_local';
  if (fields !== null && changedColumns(fields, remote.fields).length === 0) return 'settle';
  return newer(changedAt, remote, skewMs);
}
