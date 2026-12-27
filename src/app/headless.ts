/** The `BacklogDrain` task Kotlin starts after a tap with the app closed (LLD §4.4). */
import type { Publisher } from '../services/publisher';
import { withinLimit } from './withinLimit';

/** Under the 30 s that DrainService allows. */
export const DRAIN_LIMIT_MS = 20_000;

type Open = () => Promise<{ publisher: Pick<Publisher, 'publish'> }>;

/**
 * Always resolves, within the limit: after an error the actions are still with Kotlin and are
 * applied at the next trigger.
 */
export async function runDrainTask(open: Open, limitMs = DRAIN_LIMIT_MS): Promise<void> {
  const work = open()
    .then(({ publisher }) => publisher.publish())
    // `getContainer` has logged the code, and `publish` never rejects.
    .catch(() => undefined);
  await withinLimit(work, limitMs, undefined);
}
