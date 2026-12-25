/** When recorded taps are applied while the app runs (LLD §4.4). */
import type { NativeBridge } from '../ports/native';
import type { Publisher } from '../services/publisher';

interface Parts {
  publisher: Pick<Publisher, 'publish'>;
  bridge: Pick<NativeBridge, 'onActionsRecorded'>;
}

interface AppStates {
  addEventListener(type: 'change', listener: (state: string) => void): unknown;
}

/** At app start, on returning to the app and on `actionsRecorded`. */
export function startDrainTriggers(open: () => Promise<Parts>, appState: AppStates): void {
  let listening = false;
  const refresh = async (): Promise<void> => {
    try {
      const { publisher, bridge } = await open();
      if (!listening) {
        listening = true;
        bridge.onActionsRecorded(() => void publisher.publish());
      }
      await publisher.publish();
    } catch {
      // `getContainer` has logged the code; the next return to the app tries again.
    }
  };
  appState.addEventListener('change', (state) => {
    if (state === 'active') void refresh();
  });
  void refresh();
}
