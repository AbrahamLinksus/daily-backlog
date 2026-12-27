/** The sync state that a failure or an unfinished read leaves (LLD §5.1). */
import {
  MissingColumnError,
  NoAccessError,
  NotionBusyError,
  NotionDataError,
  NotionError,
  NotionOfflineError,
  NotionRequestError,
  NotionUnavailableError,
  KeyVaultError,
  StoreBusyError,
} from '../../domain/errors';
import type { SyncState } from '../../domain/settings';
import { LeaseLostError } from './lease';

/** Failures that have no state of their own leave the one before. */
const KEEPS_STATE = [NotionError, KeyVaultError, StoreBusyError, LeaseLostError];

/** Notion was reached, but did not give the rows. */
export const isReadFailure = (error: unknown): boolean =>
  [NotionUnavailableError, NotionRequestError, NotionDataError].some(
    (kind) => error instanceof kind,
  );

/**
 * While the question about an empty Notion is open its state stays, so that the screen still shows
 * it. Sending goes by the stored mark (D-88).
 */
export const unread = (previous: SyncState): SyncState =>
  previous.kind === 'ask_empty' ? previous : { kind: 'read_failed' };

/** What nobody expects is thrown on. */
export function failureState(error: unknown, previous: SyncState, now: number): SyncState {
  if (error instanceof MissingColumnError) return { kind: 'missing_column', name: error.column };
  if (error instanceof NoAccessError) return { kind: 'no_access' };
  if (error instanceof NotionBusyError) return { kind: 'busy', until: error.until };
  if (error instanceof NotionOfflineError) {
    return { kind: 'offline', since: previous.kind === 'offline' ? previous.since : now };
  }
  if (KEEPS_STATE.some((kind) => error instanceof kind)) return previous;
  throw error;
}
