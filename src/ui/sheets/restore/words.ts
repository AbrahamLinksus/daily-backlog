/** What the Restore sheet says about an error and about where it has got. */
import { NotABackupError, NotionOfflineError, SafetyCopyError } from '../../../domain/errors';
import { saveFailedText } from '../../../domain/text';
import { restoreText } from '../../../domain/textBackup';
import { packText } from '../../../domain/textPacks';
import type { RestoreState } from './state';

/** Why no file is shown. Nothing was being saved, so it never says so. */
export function openSentence(error: unknown): string {
  if (error instanceof NotABackupError) return restoreText.notABackup;
  return error instanceof NotionOfflineError ? restoreText.needsInternet : restoreText.openFailed;
}

/** Why the tap on Restore did not restore. */
export function restoreSentence(error: unknown): string {
  if (error instanceof SafetyCopyError) return restoreText.safetyCopyFailed;
  return error instanceof NotionOfflineError ? restoreText.needsInternet : saveFailedText;
}

/** For a screen reader: what is new on the sheet. Null says nothing. */
export function spokenFor(state: RestoreState): string | null {
  switch (state.k) {
    case 'start':
      return state.error;
    case 'reading':
      return state.slow ? packText.slow : restoreText.reading;
    case 'restoring':
      return state.slow ? packText.slow : restoreText.restoring;
    case 'done':
      return restoreText.done;
    case 'ask': {
      const { day, count } = state.opened;
      const list = `${restoreText.fileSummary(day, count)}. ${restoreText.willRemove(state.plan.remove.length)}`;
      return state.note === null ? list : `${state.note} ${list}`;
    }
  }
}
