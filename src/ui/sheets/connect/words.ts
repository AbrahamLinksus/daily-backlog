/** A failed `choose` in words, and whether only Disconnect or another key leads on. */
import {
  OldColumnError,
  OldDatabaseBackError,
  OldDatabaseRefusedError,
  UnsentChangesError,
} from '../../../domain/errors';
import { connectScreenText, connectText } from '../../../domain/textSync';
import { connectMessage } from '../../../services/sync/connect';
import type { Services } from '../../services';

export interface Failure {
  text: string;
  /** True where the list also offers Disconnect. */
  stuck?: boolean;
}

/** Sync now cannot send anything while Notion refuses the saved key. */
export const keyRefused = async (store: Services['store']): Promise<boolean> =>
  (await store.setting('sync')).kind === 'no_access';

export async function chooseFailure(store: Services['store'], error: unknown): Promise<Failure> {
  if (error instanceof OldDatabaseRefusedError) {
    return { text: connectScreenText.oldRefused, stuck: true };
  }
  if (error instanceof OldColumnError) {
    return { text: connectText.oldMissingColumn(error.column) };
  }
  if (error instanceof OldDatabaseBackError) return { text: connectScreenText.oldBack };
  const held = error instanceof UnsentChangesError && !error.disconnected;
  if (held && (await keyRefused(store))) {
    return { text: connectScreenText.unsentRefused(error.changes), stuck: true };
  }
  return { text: connectMessage('choose', error) };
}
