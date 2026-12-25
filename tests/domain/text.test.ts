import { afterEach, describe, expect, it, jest } from '@jest/globals';

import { addDays, clockOf, dayOf } from '../../src/domain/dates';
import {
  APP_NAME,
  HIDDEN_LATE_LINE,
  backlogText,
  characterLines,
  clockText,
  dayName,
  deleteText,
  dueText,
  lateLine,
  longDate,
  morningText,
  scheduleText,
  shortDate,
  shortDayName,
  taskMetaText,
  toastText,
  todayText,
} from '../../src/domain/text';

const THURSDAY = dayOf(2026, 12, 24);
const FRIDAY = dayOf(2026, 12, 25);
const MONDAY = dayOf(2026, 12, 28);
const HALF_FIVE = clockOf(17, 30);

describe('APP_NAME', () => {
  it('APP_NAME when read is the product name', () => {
    expect(APP_NAME).toBe('Daily Backlog');
  });
});

describe('day and month names', () => {
  it('dayName and shortDayName over a week are the fixed English names', () => {
    const week = Array.from({ length: 7 }, (_, i) => addDays(dayOf(2026, 12, 27), i));

    expect(week.map(dayName)).toEqual([
      'Sunday',
      'Monday',
      'Tuesday',
      'Wednesday',
      'Thursday',
      'Friday',
      'Saturday',
    ]);
    expect(week.map(shortDayName)).toEqual(['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']);
  });

  it('shortDate over a year is the fixed English month names', () => {
    const months = Array.from({ length: 12 }, (_, i) => shortDate(dayOf(2026, i + 1, 5)));

    expect(months.join(', ')).toBe(
      '5 Jan, 5 Feb, 5 Mar, 5 Apr, 5 May, 5 Jun, 5 Jul, 5 Aug, 5 Sep, 5 Oct, 5 Nov, 5 Dec',
    );
  });
});

describe('phone language', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('date wording when built never asks the phone for its language', () => {
    const spies = [
      jest.spyOn(Date.prototype, 'toLocaleDateString'),
      jest.spyOn(Date.prototype, 'toLocaleTimeString'),
      jest.spyOn(Date.prototype, 'toLocaleString'),
      jest.spyOn(Intl, 'DateTimeFormat'),
    ];

    longDate(FRIDAY);
    clockText(HALF_FIVE);
    dueText({ deadline: MONDAY, done: false }, THURSDAY);

    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
  });
});

describe('spec examples without a day name', () => {
  it('done count reads as in US-05', () => {
    expect(todayText.doneCount(2, 5)).toBe('2 of 5 done');
  });

  it('passed time is refused in the words of F-3, and a passed day likewise', () => {
    expect(scheduleText.timePassed).toBe('That time has passed. Pick a later one.');
    expect(scheduleText.dayPassed).toBe('That day has passed. Pick a later one.');
  });

  it('full-day choices are the two of US-07', () => {
    expect(scheduleText.pickAnotherDay).toBe('Pick another day');
    expect(scheduleText.addAnyway).toBe('Add anyway');
  });

  it('task meta reads as in F-3, F-11 and US-02', () => {
    expect(taskMetaText.reminderAt(clockOf(15, 10))).toBe('Reminder at 3:10 PM');
    expect(taskMetaText.time(HALF_FIVE, false)).toBe('5:30 PM');
    expect(taskMetaText.time(HALF_FIVE, true)).toBe('5:30 PM, late');
    expect(taskMetaText.fromChat).toBe('Added from chat');
    expect(dueText({ deadline: dayOf(2026, 12, 22), done: false }, THURSDAY)?.text).toBe(
      'Overdue since 22 Dec',
    );
  });
});

describe('spec lines without a day name', () => {
  it('character lines read as in F-6', () => {
    expect(characterLines.nothing_done.line).toBe('We have all day. Technically.');
    expect(characterLines.started(1).line).toBe('One down. I barely moved.');
    expect(characterLines.over_halfway(3).line).toBe('Three done. Smooth work.');
    expect(characterLines.nearly_there.line).toBe("One to go. Don't stop now.");
    expect(characterLines.all_done.line).toBe('All clear. Enjoy your evening.');
    expect(characterLines.given_up.line).toBe("That's enough for today.");
    expect(characterLines.tooMany).toBe("That's a lot for one day. Move something?");
    expect(lateLine('Renew car insurance')).toBe('“Renew car insurance” is still waiting.');
    expect(HIDDEN_LATE_LINE).toBe('One task is still waiting.');
  });

  it('morningText with a deadline today adds the count (F-11)', () => {
    const words = morningText(2, 'Submit expense form', 1);

    expect(words).toEqual({
      title: '2 tasks today',
      text: 'First: Submit expense form. 1 due today',
    });
  });

  it('delete sheet asks and names the task (US-16)', () => {
    expect(deleteText.title).toBe('Delete this task?');
    expect(deleteText.body('Cancel the gym')).toContain('“Cancel the gym”');
  });
});

describe('counts and empty values', () => {
  it('counts of one are singular', () => {
    expect(todayText.canWait(1)).toBe('1 task can wait.');
    expect(backlogText.summary(1)).toBe('1 task without a day, soonest deadline first');
    expect(scheduleText.dayLoad(1)).toBe('1 task');
  });

  it('counts above one are plural and none is free', () => {
    expect(todayText.canWait(3)).toBe('3 tasks can wait.');
    expect(todayText.leftOver(2)).toBe('2 left over');
    expect(scheduleText.dayLoad(0)).toBe('Free');
    expect(scheduleText.titleCounter(180, 200)).toBe('180 of 200');
  });

  it('a task without a day goes to the backlog', () => {
    expect(scheduleText.addTo(null, THURSDAY)).toBe('Add to backlog');
    expect(toastText.added(null, 2, 7, THURSDAY)).toBe('Added to your backlog, ranked 2 of 7');
  });

  it('snoozed toast gives the label and the reminder time', () => {
    const text = toastText.snoozed('Numb it for 1h', clockOf(15, 10));

    expect(text).toBe('Numb it for 1h. Reminder at 3:10 PM');
  });
});
