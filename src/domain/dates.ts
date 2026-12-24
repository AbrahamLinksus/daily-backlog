/** Calendar days and clock times as plain strings, in the phone's own calendar (LLD §1.1). */
export type Day = string & { __day: true }; // 'YYYY-MM-DD'
export type Clock24 = string & { __time: true }; // 'HH:MM'
export interface Now {
  ms: number;
  day: Day;
  time: Clock24;
}

const DAY_MS = 86_400_000;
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
