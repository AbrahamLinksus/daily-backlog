/**
 * Make, Import and Save that have not really ended, also when their sheet has closed. Each runs
 * once at a time: a second import would add the pack twice, and saves share one native thread.
 */
import type { Services } from '../../services';

export type Kind = 'make' | 'import' | 'save';

const running = new WeakMap<Services['characters'], Set<Kind>>();

export function isRunning(characters: Services['characters'], kind: Kind): boolean {
  return running.get(characters)?.has(kind) ?? false;
}

/** `call`, counted as running until it settles. */
export function holding<T>(
  characters: Services['characters'],
  kind: Kind,
  call: Promise<T>,
): Promise<T> {
  const kinds = running.get(characters) ?? new Set<Kind>();
  running.set(characters, kinds.add(kind));
  return call.finally(() => kinds.delete(kind));
}
