/**
 * When recorded taps are applied while the app runs (LLD §4.4), and the sync (§5.4) and the daily
 * backup (§10.2) when it opens.
 */
import type { Logger } from '../ports/logger';
import type { NativeBridge } from '../ports/native';
import type { Backup } from '../services/backup';
import type { Publisher } from '../services/publisher';
import type { SyncService } from '../services/sync/syncService';
import { quietSync } from './syncRequests';
import { PUBLISH_WAIT_MS, withinLimit } from './withinLimit';

interface Parts {
  publisher: Pick<Publisher, 'publish'>;
  bridge: Pick<NativeBridge, 'onActionsRecorded'>;
  backup: Pick<Backup, 'runDaily'>;
  sync: Pick<SyncService, 'syncNow'>;
  logger: Pick<Logger, 'log'>;
}

interface AppStates {
  /** `background` when Android started the app for a task, with no screen. */
  currentState?: string | null | undefined;
  addEventListener(type: 'change', listener: (state: string) => void): unknown;
}

/**
 * Publishes at app start, on returning to the app and on `actionsRecorded`. The first two also
 * sync and back up, after the publish so that neither delays it, and unwaited. A publish that
 * hangs holds them for `PUBLISH_WAIT_MS` only. A start in the background is not an opening.
 */
export function startDrainTriggers(open: () => Promise<Parts>, appState: AppStates): void {
  let listening = false;
  const refresh = async (opened: boolean): Promise<void> => {
    try {
      const { publisher, bridge, backup, sync, logger } = await open();
      if (!listening) {
        listening = true;
        bridge.onActionsRecorded(() => void publisher.publish());
      }
      await withinLimit(publisher.publish(), PUBLISH_WAIT_MS, undefined);
      if (opened) void quietSync(sync, logger, 'open');
      void backup.runDaily();
    } catch {
      // `getContainer` has logged the code; the next return to the app tries again.
    }
  };
  appState.addEventListener('change', (state) => {
    if (state === 'active') void refresh(true);
  });
  void refresh(appState.currentState !== 'background');
}
