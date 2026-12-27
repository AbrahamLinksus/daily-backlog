/**
 * When recorded taps are applied while the app runs (LLD §4.4), and the daily backup when it
 * opens (§10.2).
 */
import type { NativeBridge } from '../ports/native';
import type { Backup } from '../services/backup';
import type { Publisher } from '../services/publisher';
import { PUBLISH_WAIT_MS, withinLimit } from './withinLimit';

interface Parts {
  publisher: Pick<Publisher, 'publish'>;
  bridge: Pick<NativeBridge, 'onActionsRecorded'>;
  backup: Pick<Backup, 'runDaily'>;
}

interface AppStates {
  addEventListener(type: 'change', listener: (state: string) => void): unknown;
}

/**
 * Publishes at app start, on returning to the app and on `actionsRecorded`. The first two also
 * back up, after the publish so that the folder delays nothing, and unwaited. A publish that
 * hangs holds the backup for `PUBLISH_WAIT_MS` only.
 */
export function startDrainTriggers(open: () => Promise<Parts>, appState: AppStates): void {
  let listening = false;
  const refresh = async (): Promise<void> => {
    try {
      const { publisher, bridge, backup } = await open();
      if (!listening) {
        listening = true;
        bridge.onActionsRecorded(() => void publisher.publish());
      }
      await withinLimit(publisher.publish(), PUBLISH_WAIT_MS, undefined);
      void backup.runDaily();
    } catch {
      // `getContainer` has logged the code; the next return to the app tries again.
    }
  };
  appState.addEventListener('change', (state) => {
    if (state === 'active') void refresh();
  });
  void refresh();
}
