import { afterEach, describe, expect, it, jest } from '@jest/globals';

import { SystemClock } from '../../../src/adapters/system/systemClock';
import type { Logger } from '../../../src/ports/logger';

/** Built from local parts, so the expected text holds in every time zone. */
const CASES: [string, Date, string, string][] = [
  ['the last minute of a year', new Date(2026, 11, 31, 23, 59), '2026-12-31', '23:59'],
  ['the first minute of a year', new Date(2027, 0, 1, 0, 0), '2027-01-01', '00:00'],
  ['a leap day', new Date(2028, 1, 29, 12, 5), '2028-02-29', '12:05'],
];

describe('SystemClock', () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  it.each(CASES)('now at %s gives the local day and time', (_name, date, day, time) => {
    jest.useFakeTimers({ now: date });

    expect(new SystemClock().now()).toEqual({ ms: date.getTime(), day, time });
  });

  // As on the phone after a change of zone: `Intl` answers for the new one, `Date` for the old.
  it('now takes the zone from Intl, not from Date, which keeps it from the start', () => {
    jest.useFakeTimers({ now: Date.UTC(2026, 11, 25, 14, 30) });
    const stale = jest.spyOn(Date.prototype, 'getHours').mockReturnValue(3);
    const Real = Intl.DateTimeFormat;
    const moved = jest
      .spyOn(Intl, 'DateTimeFormat')
      .mockImplementation(
        (locale, options) => new Real(locale, { ...options, timeZone: 'Pacific/Auckland' }),
      );

    const now = new SystemClock().now();
    stale.mockRestore();
    moved.mockRestore();

    expect([now.day, now.time]).toEqual(['2026-12-26', '03:30']);
  });
});

describe('SystemClock in a zone half an hour off', () => {
  it('now gives the half hour and the next day', () => {
    jest.useFakeTimers({ now: Date.UTC(2026, 11, 25, 19, 0) });
    const Real = Intl.DateTimeFormat;
    jest
      .spyOn(Intl, 'DateTimeFormat')
      .mockImplementation(
        (locale, options) => new Real(locale, { ...options, timeZone: 'Asia/Kolkata' }),
      );

    expect(new SystemClock().now()).toMatchObject({ day: '2026-12-26', time: '00:30' });
    jest.restoreAllMocks();
    jest.useRealTimers();
  });
});

describe('SystemClock on an engine without plain Intl parts', () => {
  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  it('now falls back to Date', () => {
    jest.useFakeTimers({ now: new Date(2026, 11, 31, 23, 59) });
    jest.spyOn(Intl.DateTimeFormat.prototype, 'formatToParts').mockReturnValue([]);

    expect(new SystemClock().now()).toMatchObject({ day: '2026-12-31', time: '23:59' });
  });

  it('now falls back when Intl throws, and logs that once', () => {
    jest.useFakeTimers({ now: new Date(2026, 11, 31, 23, 59) });
    jest.spyOn(Intl, 'DateTimeFormat').mockImplementation(() => {
      throw new RangeError('no zone data');
    });
    const clock = new SystemClock();
    // As the real logger does, this one asks the clock for the time.
    const log = jest.fn<Logger['log']>(() => void clock.now());
    clock.logTo({ log, entries: () => [], subscribe: () => () => undefined });

    expect(clock.now()).toMatchObject({ day: '2026-12-31', time: '23:59' });
    new SystemClock().now();
    clock.now();

    expect(log.mock.calls).toEqual([['clock.zone_fallback']]);
  });
});
