/** Where a restore has got, as the sheet shows it. */
import type { RestorePlan } from '../../../domain/backup/restorePlan';
import type { OpenedBackup } from '../../../services/restore';

export interface Chosen {
  opened: OpenedBackup;
  /** The removal list on screen. */
  plan: RestorePlan;
}

export type RestoreState =
  | { k: 'start'; picking: boolean; error: string | null }
  | { k: 'reading'; slow: boolean }
  /** Waits for a tap on Restore. `note` says why it is asked again. */
  | ({ k: 'ask'; note: string | null; failed: boolean } & Chosen)
  /** `asked` is false where `needsAsking` said no. */
  | ({ k: 'restoring'; asked: boolean; slow: boolean } & Chosen)
  | ({ k: 'done' } & Chosen);
