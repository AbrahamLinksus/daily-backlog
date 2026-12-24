import { afterEach, describe, expect, it, jest } from '@jest/globals';

import { SystemClock } from '../../../src/adapters/system/systemClock';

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
});
