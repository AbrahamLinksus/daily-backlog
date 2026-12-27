/** The `BacklogDrain` task Kotlin starts after a tap with the app closed (LLD §4.4). */
import type { Publisher } from '../services/publisher';
import type { ChangeSync } from './syncRequests';
import { withinLimit } from './withinLimit';

/** Under the 30 s that DrainService allows. */
export const DRAIN_LIMIT_MS = 20_000;

type Open = () => Promise<{
  publisher: Pick<Publisher, 'publish'>;
  changes: Pick<ChangeSync, 'settled'>;
}>;

/**
 * Publishes, then stays for the sync that an applied tap asked for. Always resolves, within the
 * limit: after an error the actions are still with Kotlin and are applied at the next trigger,
 * and what was not sent waits in the outbox.
 */
export async function runDrainTask(open: Open, limitMs = DRAIN_LIMIT_MS): Promise<void> {
  const work = open()
    .then(async ({ publisher, changes }) => {
      await publisher.publish();
      await changes.settled();
    })
    // `getContainer` has logged the code, and neither call above rejects.
    .catch(() => undefined);
  await withinLimit(work, limitMs, undefined);
}
