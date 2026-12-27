/** What the Restore sheet says when Notion stops a restore. */
import { describe, expect, it } from '@jest/globals';

import {
  MissingColumnError,
  NoAccessError,
  NotionBusyError,
  NotionDataError,
  NotionOfflineError,
  NotionRequestError,
  NotionUnavailableError,
  StoreBusyError,
  SyncRunningError,
} from '../../../src/domain/errors';
import { openSentence, restoreSentence } from '../../../src/ui/sheets/restore/words';

const NOT_READ = "Couldn't get the latest from Notion, so nothing was restored. Try again.";

const CASES: [Error, string][] = [
  [new NotionOfflineError('restore'), 'Connect to the internet to restore.'],
  [new NoAccessError('restore'), "Notion won't let the app in. Check the key in Settings."],
  [
    new MissingColumnError('Notes'),
    'The “Notes” column in Notion is missing, renamed or changed. Put it back as it was, then try again.',
  ],
  [new NotionBusyError('restore', 0), 'Notion is busy. Wait a minute, then try again.'],
  [new NotionUnavailableError('restore', null, 'read_failed'), NOT_READ],
  [new NotionRequestError('restore', 400, 'validation_error'), NOT_READ],
  [new NotionDataError('restore'), NOT_READ],
  [
    new SyncRunningError(),
    "Couldn't sync with Notion just now, perhaps because a sync is already running. Nothing was restored. Try again in a few minutes.",
  ],
];

describe.each(CASES)('a restore stopped by %p', (error, words) => {
  it('says why after the file is picked, and after the tap on Restore', () => {
    expect([openSentence(error), restoreSentence(error)]).toEqual([words, words]);
  });
});

it('keeps its own words for a store that stayed busy', () => {
  expect(restoreSentence(new StoreBusyError('x'))).toBe("That didn't save. Try again.");
  expect(openSentence(new StoreBusyError('x'))).toBe("The file couldn't be opened. Try again.");
});
