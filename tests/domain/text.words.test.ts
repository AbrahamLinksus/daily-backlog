import { describe, expect, it } from '@jest/globals';

import { clockOf, dayOf } from '../../src/domain/dates';
import {
  backlogText,
  characterText,
  commonText,
  deleteText,
  scheduleText,
  spokenAction,
  startingText,
  taskMetaText,
  taskText,
  toastText,
  todayText,
  weekText,
} from '../../src/domain/text';

const THURSDAY = dayOf(2026, 12, 24);
const FRIDAY = dayOf(2026, 12, 25);
const HALF_FIVE = clockOf(17, 30);

const BUILT_TEXTS = [
  todayText.doneCount(1, 2),
  todayText.dayDoneCount(FRIDAY, 1, 2),
  todayText.canWait(2),
  todayText.leftOver(2),
  backlogText.summary(2),
  taskMetaText.time(HALF_FIVE, true),
  taskMetaText.reminderAt(HALF_FIVE),
  weekText.dayTitle(FRIDAY, THURSDAY),
  weekText.dayNote(FRIDAY, 6, 5),
  scheduleText.titleCounter(180, 200),
  scheduleText.dayLoad(2),
  scheduleText.addTo(FRIDAY, THURSDAY),
  scheduleText.scheduleFor(FRIDAY, THURSDAY),
  scheduleText.afterDeadline(FRIDAY),
  scheduleText.fullDay(FRIDAY, 5, THURSDAY),
  deleteText.body('Cancel the gym'),
  toastText.added(FRIDAY, 1, 2, THURSDAY),
  toastText.scheduled(FRIDAY, HALF_FIVE, THURSDAY),
  toastText.snoozed('Snooze for 1h', HALF_FIVE),
  spokenAction('Done', 'Cancel the gym'),
  startingText,
];

describe('fixed and spoken words', () => {
  it.each([
    [toastText.saved, 'Saved'],
    [toastText.notDone, 'Marked as not done'],
    [toastText.toBacklog, 'Back in your backlog'],
    [toastText.deleted, 'Deleted'],
    [toastText.calledItADay, "Today's reminders are off. See you at the evening review."],
    [toastText.keptGoing, 'Reminders are back on'],
    [startingText, 'Starting'],
    [commonText.noReminder, 'No reminder'],
    [scheduleText.clearDeadline, 'Clear deadline'],
    [scheduleText.clearReminder, 'Clear reminder'],
  ])('fixed text %s reads as written', (text, expected) => {
    expect(text).toBe(expected);
  });

  it('spokenAction reads the plain action, then the task title', () => {
    expect(spokenAction('Move to Friday', 'Cancel the gym')).toBe('Move to Friday, Cancel the gym');
  });

  it('words of every group have no exclamation marks', () => {
    const groups = [commonText, todayText, backlogText, taskMetaText, weekText];
    const sheets = [scheduleText, taskText, deleteText, characterText, toastText];
    const fixed = [...groups, ...sheets]
      .flatMap((group) => Object.values(group))
      .filter((value) => typeof value === 'string');

    expect([...fixed, ...BUILT_TEXTS].filter((value) => value.includes('!'))).toEqual([]);
  });
});
