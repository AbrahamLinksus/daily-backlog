/** Calendar days and clock times as plain strings, in the phone's own calendar (LLD §1.1). */
export type Day = string & { __day: true }; // 'YYYY-MM-DD'
export type Clock24 = string & { __time: true }; // 'HH:MM'
export interface Now {
  ms: number;
  day: Day;
  time: Clock24;
}

const DAY_MS = 86_400_000;
const MINUTE_MS = 60_000;
const MINUTES_PER_DAY = 1440;
const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const CLOCK_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

const pad = (n: number, width: number): string => String(n).padStart(width, '0');

const utcDay = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

/** The day if the text is a real calendar date, else null. */
export function parseDay(text: string): Day | null {
  if (!DAY_PATTERN.test(text)) return null;
  const ms = Date.parse(`${text}T00:00:00Z`);
  return !Number.isNaN(ms) && utcDay(ms) === text ? (text as Day) : null;
}

export function parseClock24(text: string): Clock24 | null {
  return CLOCK_PATTERN.test(text) ? (text as Clock24) : null;
}

/** From calendar parts; month is 1 to 12. */
export function dayOf(year: number, month: number, date: number): Day {
  return `${pad(year, 4)}-${pad(month, 2)}-${pad(date, 2)}` as Day;
}

export function clockOf(hours: number, minutes: number): Clock24 {
  return `${pad(hours, 2)}:${pad(minutes, 2)}` as Clock24;
}

/** Calendar arithmetic in UTC, so daylight saving has no effect. */
export function addDays(day: Day, count: number): Day {
  return utcDay(Date.parse(`${day}T00:00:00Z`) + count * DAY_MS) as Day;
}

export const DAY_LENGTH_MS = DAY_MS;

/** Whole calendar days from `from` to `to`; negative if `to` is earlier. */
export function daysBetween(from: Day, to: Day): number {
  return (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS;
}

/** 0 is Sunday. */
export function weekdayOf(day: Day): number {
  return new Date(`${day}T00:00:00Z`).getUTCDay();
}

export function minutesOfDay(time: Clock24): number {
  return Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
}

/**
 * The first whole minute at least `minutes` from now, as a day and a clock time. A daylight saving
 * change in between is not counted.
 */
export function minutesAhead(now: Now, minutes: number): { day: Day; time: Clock24 } {
  const started = now.ms % MINUTE_MS === 0 ? 0 : 1;
  const total = minutesOfDay(now.time) + minutes + started;
  const inDay = total % MINUTES_PER_DAY;
  return {
    day: addDays(now.day, Math.floor(total / MINUTES_PER_DAY)),
    time: clockOf(Math.floor(inDay / 60), inDay % 60),
  };
}

/**
 * That wall time in the phone's zone, in epoch milliseconds. A time the clock skips moves forward
 * and a repeated one takes its first pass, as Kotlin arms them. Read with `Date`, so it uses the
 * zone the app started with: not for a running app that must follow a change of zone.
 */
export function epochOf(day: Day, time: Clock24): number {
  const [year, month, date] = [day.slice(0, 4), day.slice(5, 7), day.slice(8)].map(Number);
  const minutes = minutesOfDay(time);
  const [hours, mins] = [Math.floor(minutes / 60), minutes % 60];
  return new Date(year ?? 0, (month ?? 1) - 1, date ?? 1, hours, mins).getTime();
}

const ZONE_PARTS: Intl.DateTimeFormatOptions = {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
};

/** `Date`'s own reading of the zone, which is the one the app started with. */
export function dateWallClock(epochMs: number): { day: Day; time: Clock24 } {
  const at = new Date(epochMs);
  return {
    day: dayOf(at.getFullYear(), at.getMonth() + 1, at.getDate()),
    time: clockOf(at.getHours(), at.getMinutes()),
  };
}

/**
 * The day and clock time the phone's zone shows at that moment, clock changes included. Asked of
 * `Intl`, made anew each time: the app's engine keeps the zone it started with for `Date`, so a
 * change of zone would not show until a restart. Null if `Intl` gives no plain numbers.
 */
function plainParts(epochMs: number): { day: Day; time: Clock24 } | null {
  const parts = new Intl.DateTimeFormat('en-GB', ZONE_PARTS).formatToParts(epochMs);
  const value = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  const [year, month, date] = [value('year'), value('month'), value('day')];
  const [hour, minute] = [value('hour'), value('minute')];
  const plain = [year, month, date, hour, minute].every(Number.isInteger);
  if (!plain || parts.some((part) => part.type === 'dayPeriod')) return null;
  // Some engines write midnight as 24.
  return { day: dayOf(year, month, date), time: clockOf(hour % 24, minute) };
}

/** As `plainParts`, and null as well if `Intl` fails: the clock must never stop the start. */
export function zoneWallClock(epochMs: number): { day: Day; time: Clock24 } | null {
  try {
    return plainParts(epochMs);
  } catch {
    return null;
  }
}

export const wallClock = (epochMs: number): { day: Day; time: Clock24 } =>
  zoneWallClock(epochMs) ?? dateWallClock(epochMs);

export const clockAt = (epochMs: number): Clock24 => wallClock(epochMs).time;

/** About when today began, without reading the phone's zone. */
export function startOfToday(now: Now): number {
  return now.ms - (now.ms % MINUTE_MS) - minutesOfDay(now.time) * MINUTE_MS;
}
