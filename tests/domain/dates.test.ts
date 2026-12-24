import { describe, expect, it } from '@jest/globals';

import { addDays, clockOf, dayOf, parseClock24, parseDay, type Day } from '../../src/domain/dates';

describe('dates', () => {
  it.each([
    ['2026-12-31', 1, '2027-01-01'],
    ['2028-02-28', 1, '2028-02-29'],
    ['2027-03-01', -1, '2027-02-28'],
  ])('addDays %s plus %i is %s', (from, count, expected) => {
    expect(addDays(from as Day, count)).toBe(expected);
  });

  it.each(['2027-02-29', '2026-13-01', '2026-1-1', 'today'])('parseDay %s is null', (text) => {
    expect(parseDay(text)).toBeNull();
  });

  it.each(['24:00', '9:00', '12:60'])('parseClock24 %s is null', (text) => {
    expect(parseClock24(text)).toBeNull();
  });

  it('dayOf and clockOf when given small parts pad them', () => {
    expect([dayOf(2027, 1, 5), clockOf(7, 3)]).toEqual(['2027-01-05', '07:03']);
  });
});
