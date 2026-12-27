/** What the Restore sheet says about an error and about where it has got. */
import {
  MissingColumnError,
  NoAccessError,
  NotABackupError,
  NotionBusyError,
  NotionError,
  NotionOfflineError,
  SafetyCopyError,
  SyncRunningError,
} from '../../../domain/errors';
import { saveFailedText } from '../../../domain/text';
import { restoreText } from '../../../domain/textBackup';
import { packText } from '../../../domain/textPacks';
import { connectText, syncText } from '../../../domain/textSync';
import type { RestoreState } from './state';

/** What the sync before a restore was stopped by; null for any other error. */
function notionSentence(error: unknown): string | null {
  if (error instanceof NotionOfflineError) return restoreText.needsInternet;
  if (error instanceof NoAccessError) return syncText.noAccess;
  if (error instanceof MissingColumnError) return connectText.missingColumn(error.column);
  if (error instanceof NotionBusyError) return connectText.busy;
  if (error instanceof NotionError) return restoreText.notRead;
  return error instanceof SyncRunningError ? restoreText.syncRunning : null;
}

/** Why no file is shown. Nothing was being saved, so it never says so. */
export function openSentence(error: unknown): string {
  if (error instanceof NotABackupError) return restoreText.notABackup;
  return notionSentence(error) ?? restoreText.openFailed;
}

/** Why the tap on Restore did not restore. */
export function restoreSentence(error: unknown): string {
  if (error instanceof SafetyCopyError) return restoreText.safetyCopyFailed;
  return notionSentence(error) ?? saveFailedText;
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
      const file = `${restoreText.fileSummary(day, count)}. ${restoreText.goesBack}`;
      const list = `${file} ${restoreText.willRemove(state.plan.remove.length)}`;
      return state.note === null ? list : `${state.note} ${list}`;
    }
  }
}
