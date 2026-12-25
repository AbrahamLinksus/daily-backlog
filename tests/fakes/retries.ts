import type { Publisher } from '../../src/services/publisher';

/**
 * For the end of a test: an attempt still running over the closed database would fail and leave a
 * retry timer behind, which keeps the test process alive.
 */
export function silenceRetries(publisher: Publisher): void {
  const freshness = publisher['freshness'];
  freshness.started();
  freshness.answered = () => undefined;
}
