import { describe, expect, it } from '@jest/globals';

import { clockOf, dayOf } from '../../src/domain/dates';
import {
  characterLines,
  dueText,
  eveningText,
  movedLine,
  scheduleText,
  toastText,
  todayText,
  weekText,
} from '../../src/domain/text';

const THURSDAY = dayOf(2026, 12, 24);
const FRIDAY = dayOf(2026, 12, 25);
const MONDAY = dayOf(2026, 12, 28);
const HALF_FIVE = clockOf(17, 30);

const EXAMPLE_DAYS = [
  { day: FRIDAY, name: 'Friday', short: 'Fri', date: '25 Dec' },
  { day: MONDAY, name: 'Monday', short: 'Mon', date: '28 Dec' },
];

describe.each(EXAMPLE_DAYS)('warnings and lines for $name', ({ day, name, short, date }) => {
  it('full-day warning names the day and the count (US-07)', () => {
    expect(scheduleText.fullDay(day, 5, THURSDAY)).toBe(`${name} already has 5 tasks`);
  });

  it('after-deadline warning names the deadline (F-3)', () => {
    const text = scheduleText.afterDeadline(day);

    expect(text).toBe(`That's after the deadline, ${name} ${date}.`);
  });

  it('dueText names the deadline (US-24)', () => {
    const due = dueText({ deadline: day, done: false }, dayOf(2026, 12, 22));

    expect(due?.text).toBe(`Due ${short} ${date}`);
  });

  it('movedLine above the limit gives the new count (F-4)', () => {
    expect(movedLine(day, 6, 5)).toBe(`Moved. ${name} now has 6 tasks`);
    expect(movedLine(day, 5, 5)).toBe(`Moved to ${name}`);
  });

  it('eveningText names the next day (F-5)', () => {
    expect(eveningText(2, day)).toEqual({
      title: '2 tasks left',
      text: `Decide where they go and plan ${name}`,
    });
    expect(eveningText(1, day)).toEqual({
      title: '1 task left',
      text: `Decide where it goes and plan ${name}`,
    });
    expect(eveningText(0, day)).toEqual({ title: 'All done', text: `Plan ${name}` });
  });

  it('nothingPlanned names the day (F-6)', () => {
    expect(characterLines.nothingPlanned(day)).toBe(`Nothing planned for ${name}.`);
  });
});

describe.each(EXAMPLE_DAYS)('buttons, toasts and headings for $name', ({ day, name, date }) => {
  it('schedule buttons name the day', () => {
    expect(scheduleText.addTo(day, THURSDAY)).toBe(`Add to ${name}`);
    expect(scheduleText.scheduleFor(day, THURSDAY)).toBe(`Schedule for ${name}`);
  });

  it('toasts for adding and scheduling name the day', () => {
    expect(toastText.added(day, 2, 4, THURSDAY)).toBe(`Added to ${name}, ranked 2 of 4`);
    expect(toastText.scheduled(day, HALF_FIVE, THURSDAY)).toBe(`Scheduled for ${name} at 5:30 PM`);
    expect(toastText.scheduled(day, null, THURSDAY)).toBe(`Scheduled for ${name}`);
  });

  it('Today and Week headings name the day', () => {
    expect(todayText.dayDoneCount(day, 2, 5)).toBe(`${name}, 2 of 5 done`);
    expect(weekText.dayTitle(day, THURSDAY)).toBe(name);
    expect(weekText.dayTitle(day, day)).toBe('Today');
    expect(weekText.dayNote(day, 5, 5)).toBe(date);
    expect(weekText.dayNote(day, 6, 5)).toBe(`${date}, 6 tasks`);
  });
});

describe.each([
  { ahead: 0, today: THURSDAY, day: THURSDAY, ref: 'Thursday' },
  { ahead: 6, today: THURSDAY, day: dayOf(2026, 12, 30), ref: 'Wednesday' },
  { ahead: 7, today: THURSDAY, day: dayOf(2026, 12, 31), ref: 'Thu 31 Dec' },
  { ahead: 8, today: THURSDAY, day: dayOf(2027, 1, 1), ref: 'Fri 1 Jan' },
  { ahead: 6, today: MONDAY, day: dayOf(2027, 1, 3), ref: 'Sunday' },
  { ahead: 10, today: MONDAY, day: dayOf(2027, 1, 7), ref: 'Thu 7 Jan' },
])('buttons, toasts and warning $ahead days after $today', ({ today, day, ref }) => {
  it('name the day, with its date from a week ahead', () => {
    expect(scheduleText.addTo(day, today)).toBe(`Add to ${ref}`);
    expect(scheduleText.scheduleFor(day, today)).toBe(`Schedule for ${ref}`);
    expect(toastText.added(day, 1, 1, today)).toBe(`Added to ${ref}, ranked 1 of 1`);
    expect(toastText.scheduled(day, null, today)).toBe(`Scheduled for ${ref}`);
    expect(scheduleText.fullDay(day, 5, today)).toBe(`${ref} already has 5 tasks`);
  });
});
