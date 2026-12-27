import { describe, expect, it } from '@jest/globals';

import {
  changeDatabaseText,
  connectText,
  disconnectText,
  emptyNotionText,
  syncText,
} from '../../src/domain/textSync';

const NOW = 1_000_000_000;
const MINUTE = 60_000;

it('a new connection with 16 tasks reads "Connected, 16 tasks"', () => {
  expect(connectText.connected(16)).toBe('Connected, 16 tasks');
});

it.each([
  [0, 'Connected, 0 tasks'],
  [1, 'Connected, 1 task'],
])('a new connection with %i tasks reads "%s"', (count, words) => {
  expect(connectText.connected(count)).toBe(words);
});

it.each([
  [0, 'Offline. Nothing is waiting to be sent.'],
  [1, 'Offline. 1 change waiting.'],
  [3, 'Offline. 3 changes waiting.'],
])('offline with %i unsent changes reads "%s"', (changes, words) => {
  expect(syncText.offline(changes)).toBe(words);
});

it('a missing column is named, with what to do next', () => {
  expect(syncText.missingColumn('Done on')).toBe(
    'The “Done on” column in Notion is missing, renamed or changed. Put it back as it was, then tap Sync now.',
  );
  expect(connectText.missingColumn('Day')).toBe(
    'The “Day” column in Notion is missing, renamed or changed. Put it back as it was, then try again.',
  );
});

it.each([
  [-5 * MINUTE, 'Synced just now'],
  [MINUTE - 1, 'Synced just now'],
  [MINUTE, 'Synced 1 minute ago'],
  [4 * MINUTE, 'Synced 4 minutes ago'],
  [60 * MINUTE, 'Synced 1 hour ago'],
  [23 * 60 * MINUTE, 'Synced 23 hours ago'],
  [24 * 60 * MINUTE, 'Synced 1 day ago'],
  [72 * 60 * MINUTE, 'Synced 3 days ago'],
])('a last sync %i ms ago reads "%s"', (passed, words) => {
  expect(syncText.synced(NOW - passed, NOW)).toBe(words);
});

describe('counts', () => {
  it('waiting and unsent changes are singular and plural', () => {
    expect(syncText.waiting(1)).toBe('Saved on this phone. 1 change waiting to be sent.');
    expect(syncText.waiting(2)).toBe('Saved on this phone. 2 changes waiting to be sent.');
    expect(syncText.notSent(1)).toBe("1 change couldn't be sent. Tap Sync now to try again.");
    expect(syncText.notSent(2)).toBe("2 changes couldn't be sent. Tap Sync now to try again.");
  });

  it('the empty Notion question counts the tasks on the phone', () => {
    expect(emptyNotionText.question(1)).toBe(
      'Notion returned no tasks. Remove the task on this phone?',
    );
    expect(emptyNotionText.question(16)).toBe(
      'Notion returned no tasks. Remove the 16 on this phone?',
    );
    expect(emptyNotionText.notRemoved).toBe('Nothing was removed. Try again.');
    expect(emptyNotionText.onToday).toBe('Notion returned no tasks. Answer in Backlog.');
  });

  it('a refused database change says how many changes wait', () => {
    expect(changeDatabaseText.unsent(1)).toBe(
      '1 change waiting to be sent. Tap Sync now, then change the database.',
    );
  });
});

it('the no-access, busy, read failure and change database words read exactly', () => {
  expect(syncText.noAccess).toBe("Notion won't let the app in. Check the key in Settings.");
  expect(syncText.busy('5:30 PM')).toBe(
    'Notion is busy. Your changes are saved on this phone. Trying again after 5:30 PM.',
  );
  expect(syncText.readFailed).toBe(
    "Couldn't get the latest from Notion. Your tasks are saved on this phone. Tap Sync now to try again.",
  );
  expect(changeDatabaseText.body).toBe(
    "The tasks from your old database leave this phone. Tasks that are only on this phone are sent to the new one. If the old database can't be opened, the app asks again first. Nothing is deleted in Notion.",
  );
  expect(changeDatabaseText.confirm).toBe('Switch');
});

it.each([
  [
    0,
    'Your tasks stay on this phone and in Notion, but stop syncing. The app forgets your Notion key.',
  ],
  [
    1,
    "Your tasks stay on this phone and in Notion, but stop syncing. 1 change not sent yet won't reach Notion. It stays only on this phone. To send it first, tap Cancel, then Sync now. The app forgets your Notion key.",
  ],
  [
    3,
    "Your tasks stay on this phone and in Notion, but stop syncing. 3 changes not sent yet won't reach Notion. They stay only on this phone. To send them first, tap Cancel, then Sync now. The app forgets your Notion key.",
  ],
])('disconnect with %i unsent changes says what stays where', (unsent, words) => {
  expect(disconnectText.body(unsent)).toBe(words);
});

it.each([
  [
    1,
    '1 change waiting for your old database. Pick that one first so it can be sent, then change the database.',
  ],
  [
    2,
    '2 changes waiting for your old database. Pick that one first so they can be sent, then change the database.',
  ],
])('a change of database after disconnect with %i unsent reads "%s"', (changes, words) => {
  expect(changeDatabaseText.unsentDisconnected(changes)).toBe(words);
});

it('no count of zero reads "0 changes waiting"', () => {
  expect(syncText.waiting(0)).toBe('Saved on this phone. Nothing is waiting to be sent.');
  expect(changeDatabaseText.unsent(0)).toBe('Nothing is waiting to be sent.');
  expect(changeDatabaseText.unsentDisconnected(0)).toBe('Nothing is waiting to be sent.');
});

it('the Notion row has its words for a connected app and an uncounted queue', () => {
  expect(connectText.changeConnection).toBe('Change connection');
  expect(syncText.offlineUncounted).toBe('Offline.');
});
