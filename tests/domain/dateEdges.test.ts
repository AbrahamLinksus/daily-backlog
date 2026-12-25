import { describe, expect, it } from '@jest/globals';

import {
  addDays,
  clockOf,
  dayOf,
  epochOf,
  minutesAhead,
  parseClock24,
  parseDay,
  type Day,
} from '../../src/domain/dates';

describe('date edges', () => {
  // Days on which clocks change somewhere: none of them may skip or repeat a date.
  it.each([
    ['2027-03-13', '2027-03-14'],
    ['2027-03-28', '2027-03-29'],
    ['2027-10-31', '2027-11-01'],
    ['2027-04-03', '2027-04-04'],
  ])('addDays over a clock change from %s gives %s', (from, next) => {
    expect([addDays(from as Day, 1), addDays(next as Day, -1)]).toEqual([next, from]);
  });

  it('addDays by a whole leap year lands on the same date', () => {
    expect(addDays('2027-03-01' as Day, 366)).toBe('2028-03-01');
  });

  it.each(['2028-02-29', '2000-02-29', '2026-12-31'])('parseDay %s is that day', (text) => {
    expect(parseDay(text)).toBe(text);
  });

  it.each(['2100-02-29', '2027-04-31', '2027-00-10', '2027-01-00', ' 2027-01-01', '2027-01-01\n'])(
    'parseDay %j is null',
    (text) => {
      expect(parseDay(text)).toBeNull();
    },
  );

  it.each(['00:00', '23:59'])('parseClock24 %s is that time', (text) => {
    expect(parseClock24(text)).toBe(text);
  });
});

describe('a time set some minutes ahead', () => {
  it('the tests run in the fixed zone, not in that of the PC', () => {
    expect(new Date(2026, 11, 24, 12).getTimezoneOffset()).toBe(-60);
    expect(new Date(2027, 5, 24, 12).getTimezoneOffset()).toBe(-120);
  });

  it.each([
    {
      name: 'across midnight',
      from: [dayOf(2026, 12, 24), clockOf(23, 59)],
      minutes: 2,
      stored: '2026-12-25T00:02',
      due: '2026-12-24T23:02Z',
    },
    {
      name: 'into a skipped hour',
      from: [dayOf(2027, 3, 28), clockOf(1, 30)],
      minutes: 60,
      stored: '2027-03-28T02:31',
      due: '2027-03-28T01:31Z',
    },
    {
      name: 'into a repeated hour',
      from: [dayOf(2027, 10, 31), clockOf(1, 30)],
      minutes: 60,
      stored: '2027-10-31T02:31',
      due: '2027-10-31T00:31Z',
    },
  ] as const)('epochOf a time set $name is when it is due', (c) => {
    const [day, time] = c.from;

    // Five seconds past the minute, so the time is rounded up.
    const ahead = minutesAhead({ ms: 5000, day, time }, c.minutes);

    expect(`${ahead.day}T${ahead.time}`).toBe(c.stored);
    expect(epochOf(ahead.day, ahead.time)).toBe(Date.parse(c.due));
  });
});
