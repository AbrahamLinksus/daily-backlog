import { useState } from 'react';

import { characterText } from '../../../domain/text';
import { useAction } from '../../hooks/useAction';
import { useServices, type Services } from '../../services';
import { NoAnswerError, withLimit } from './withLimit';

/** `saved` resolves when a change to the store shows `packId` as the choice. */
function watchChoice(store: Services['store'], packId: string) {
  let stop: () => void = () => undefined;
  const saved = new Promise<void>((resolve) => {
    const read = async () => {
      if ((await store.setting('selectedPackId')) === packId) resolve();
    };
    // A failed read leaves the switch to its own answer and the limit.
    stop = store.subscribe(() => void read().catch(() => undefined));
  });
  return { saved, stop };
}

/** Switches the pack, within one limit. A switch that fails keeps the old one and says so. */
export function useSelectPack(after: () => Promise<void>) {
  const { characters, store } = useServices();
  const run = useAction();
  const [switching, setSwitching] = useState(false);
  const select = async (packId: string) => {
    setSwitching(true);
    await run(async () => {
      const choice = watchChoice(store, packId);
      try {
        // Saved is enough: only telling the phone may still be running then.
        await withLimit(Promise.race([characters.select(packId), choice.saved]));
      } catch (error) {
        if (!(error instanceof NoAnswerError)) throw error;
        // It may still switch, so nothing is said that a late answer would make untrue.
        return { message: characterText.switchSlow };
      } finally {
        choice.stop();
      }
    });
    setSwitching(false);
    // Not awaited: a pack that turned out to be gone leaves the list when it is read again.
    void after();
  };
  return { select, switching };
}
