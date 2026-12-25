import { expect, it } from '@jest/globals';

import { dayOf } from '../../src/domain/dates';
import {
  planText,
  reminderMessageText,
  reminderSettingsText,
  reminderSetupText,
  reviewText,
  testReminderText,
  widgetSettingsText,
} from '../../src/domain/textReminders';

it('the decided words read exactly as decided (D-61, D-64, D-65, D-66)', () => {
  expect(reminderMessageText).toEqual({
    alreadyDone: 'Already done',
    taskGone: 'This task is gone',
    snoozedWhileOff: 'Saved. Reminders are off for today.',
    snoozedRemindersOff: 'Saved. Reminders are off.',
    calledItADayRemindersOff: 'Done for today. Reminders are off.',
    keptGoingRemindersOff: "You're back on. Reminders are off.",
    notUpToDate: "Saved, but your reminders aren't up to date. Trying again.",
  });
  expect(testReminderText).toEqual({
    title: 'Test reminder',
    text: 'This is how your reminders will look and sound.',
  });
});

it('the widget rows of Settings read as accepted (D-68)', () => {
  expect(widgetSettingsText).toEqual({
    hideNames: 'Hide task names on widget',
    hideNamesNote: 'Keeps tasks off your home screen',
    addWidget: 'Add widget',
    addWidgetNote: 'Your progress on the home screen',
    add: 'Add',
    addByHand: 'Long-press the home screen, then choose Widgets.',
  });
});

it('review and Plan headings give counts and name the day', () => {
  expect(reviewText.leftToDecide(2)).toBe('2 left to decide');
  expect(planText.heading(dayOf(2026, 12, 25))).toBe('Plan Friday');
  expect(planText.count(3, 5)).toBe('3 of 5');
  expect(planText.alreadyPlanned(['A', 'B'])).toBe('Already planned: A, B');
  expect(planText.tooMany(5)).toBe("That's more than 5 tasks.");
});

it.each([
  [0, 'Friday is planned: 0 tasks'],
  [1, 'Friday is planned: 1 task'],
  [3, 'Friday is planned: 3 tasks'],
])('after Finish with %i planned it reads "%s"', (total, words) => {
  expect(planText.planned(dayOf(2026, 12, 25), total)).toBe(words);
});

it('setup says the two sentences of LLD §6.5 word for word', () => {
  expect(reminderSetupText.channelOff).toBe("Some reminders are turned off in Android's settings");
  expect(reminderSetupText.forceStop).toBe(
    'If you force-stop the app, reminders pause until you open it.',
  );
});

it('reminder words have no exclamation marks', () => {
  const day = dayOf(2026, 12, 25);
  const built = [
    reviewText.leftToDecide(2),
    planText.heading(day),
    planText.count(3, 5),
    planText.alreadyPlanned(['A', 'B']),
    planText.tooMany(5),
    planText.planned(day, 3),
  ];
  const groups = [
    reminderMessageText,
    testReminderText,
    reminderSettingsText,
    reviewText,
    planText,
    widgetSettingsText,
  ];
  const words = JSON.stringify([...groups, reminderSetupText, built]);

  expect(words).not.toContain('!');
});
