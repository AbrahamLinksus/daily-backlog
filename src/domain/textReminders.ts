/**
 * Words of the reminders: their messages, Settings rows, setup, evening review and Plan. Beside
 * text.ts, which has no room left under the 300 lines of a file.
 */
import type { Day } from './dates';
import { dayName } from './text';

/** Said by the app about a reminder (D-61, D-64, D-65). */
export const reminderMessageText = {
  alreadyDone: 'Already done',
  taskGone: 'This task is gone',
  /** "Remind me in 1h" on a day already called off. */
  snoozedWhileOff: 'Saved. Reminders are off for today.',
  /** "Remind me in 1h" while the Reminders switch is off; said also on a day called off. */
  snoozedRemindersOff: 'Saved. Reminders are off.',
  /** "Call it a day" and "Keep going after all" while the Reminders switch is off. */
  calledItADayRemindersOff: 'Done for today. Reminders are off.',
  keptGoingRemindersOff: "You're back on. Reminders are off.",
  notUpToDate: "Saved, but your reminders aren't up to date. Trying again.",
};

export const testReminderText = {
  title: 'Test reminder',
  text: 'This is how your reminders will look and sound.',
};

/** The reminder rows of Settings. */
export const reminderSettingsText = {
  morning: 'Morning summary',
  morningNote: "What's planned today",
  morningTime: 'Morning summary time',
  evening: 'Evening review',
  eveningNote: 'Leftovers and tomorrow',
  eveningTime: 'Evening review time',
  reminders: 'Reminders',
  remindersNote: 'On this phone',
  sounds: 'Character sounds',
  soundsNote: "Off uses the phone's default sound",
  setup: 'Reminder setup',
  setupNote: 'Check that reminders work',
  open: 'Open',
  test: 'Test reminder',
  testNote: 'See what one looks like',
  send: 'Send',
};

/** The Reminder setup sheet. The rows are named as `ReminderSetup.open` names them. */
export const reminderSetupText = {
  heading: 'Reminder setup',
  rows: {
    notifications: { name: 'Notifications', note: 'Lets reminders show' },
    channel: { name: 'Reminder types', note: 'Reminders and their sounds' },
    exactAlarms: { name: 'On-time reminders', note: 'Reminders arrive on time' },
    battery: { name: 'No battery limit', note: 'Android does not hold reminders back' },
  },
  on: 'On',
  turnOn: 'Turn on',
  channelOff: "Some reminders are turned off in Android's settings",
  forceStop: 'If you force-stop the app, reminders pause until you open it.',
  sendTest: 'Send a test reminder',
  testSent: 'It arrives in 10 seconds.',
  testFailed: "The test reminder couldn't be set. Try again.",
  checkFailed: "These settings couldn't be checked. Try again.",
};

/** One task at a time. The other choices are in text.ts and labels.ts. */
export const reviewText = {
  leftToDecide: (count: number) => `${count} left to decide`,
  anotherDay: 'Another day',
  didThis: 'I did this',
  delete: 'Delete',
};

/** Picking tomorrow's tasks, after the review. */
export const planText = {
  heading: (day: Day) => `Plan ${dayName(day)}`,
  count: (total: number, limit: number) => `${total} of ${limit}`,
  alreadyPlanned: (titles: readonly string[]) => `Already planned: ${titles.join(', ')}`,
  nothingPlanned: 'Nothing planned yet.',
  emptyBacklog: 'Your backlog is empty.',
  tooMany: (limit: number) => `That's more than ${limit} tasks.`,
  finish: 'Finish',
  /** Said after Finish: 'Friday is planned: 3 tasks'. */
  planned: (day: Day, total: number) =>
    `${dayName(day)} is planned: ${total} ${total === 1 ? 'task' : 'tasks'}`,
};

/** The widget rows of Settings. */
export const widgetSettingsText = {
  hideNames: 'Hide task names on widget',
  hideNamesNote: 'Keeps tasks off your home screen',
  addWidget: 'Add widget',
  addWidgetNote: 'Your progress on the home screen',
  add: 'Add',
  addByHand: 'Long-press the home screen, then choose Widgets.',
};
