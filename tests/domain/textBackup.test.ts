import { expect, it } from '@jest/globals';

import { dayOf } from '../../src/domain/dates';
import { backupText, restoreText } from '../../src/domain/textBackup';

const DAY = dayOf(2026, 12, 24);

it('a failed backup names its day', () => {
  expect(backupText.lastFailed(DAY)).toBe('Last backup failed on 24 Dec');
  expect(backupText.lastSaved(DAY)).toBe('Last backup on 24 Dec');
  expect(backupText.folder('Documents')).toBe('Saving to Documents');
});

it.each([
  [0, '24 Dec 2026, 0 tasks'],
  [1, '24 Dec 2026, 1 task'],
  [16, '24 Dec 2026, 16 tasks'],
])('a backup of %i tasks reads "%s"', (count, words) => {
  expect(restoreText.fileSummary(DAY, count)).toBe(words);
});

it.each([
  [0, 'No tasks will be removed.'],
  [1, 'This task will be removed'],
  [2, 'These 2 tasks will be removed'],
])('a restore that removes %i tasks says "%s"', (count, words) => {
  expect(restoreText.willRemove(count)).toBe(words);
});

it('a folder that is refused has its sentence', () => {
  expect(backupText.cannotSaveThere).toBe("The app can't save there. Choose another folder.");
});

it('the restore row says that tasks and settings are put back', () => {
  expect(restoreText.note).toBe('Put your tasks and settings back as they were in a backup file');
});

it('the question says that tasks and settings go back', () => {
  expect(restoreText.goesBack).toBe(
    'Your tasks and settings will go back to how they were in this file.',
  );
});

it('the messages the documents word are kept word for word', () => {
  expect(restoreText.notABackup).toBe("This isn't a backup from this app. Nothing was changed.");
  expect(restoreText.needsInternet).toBe('Connect to the internet to restore.');
});
