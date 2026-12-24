import { describe, expect, it } from '@jest/globals';

import { addDays, parseClock24, parseDay, type Day } from '../../src/domain/dates';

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
