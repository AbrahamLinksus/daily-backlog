/** Shared by both SQL drivers. */
import { StoreBusyError } from '../../domain/errors';

export const BUSY_TIMEOUT_MS = 5000;

/** Per connection (LLD §3.3). */
export const connectionPragmas = (busyTimeoutMs: number): string =>
  `PRAGMA busy_timeout=${busyTimeoutMs}; PRAGMA synchronous=NORMAL; PRAGMA foreign_keys=ON`;

const LOCKED = /database( table)? is (locked|busy)/i;

/** By message, not class: an error from a native module may not be `instanceof Error`. */
export const isLocked = (error: unknown): boolean =>
  typeof error === 'object' &&
  error !== null &&
  'message' in error &&
  LOCKED.test(String(error.message));

export async function asStoreError<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (isLocked(error)) throw new StoreBusyError('The database is busy.', { cause: error });
    throw error;
  }
}

/** Runs jobs one at a time, so one instance never waits on its own lock (LLD §3.4). */
export function serialQueue(): <T>(job: () => Promise<T>) => Promise<T> {
  let tail: Promise<unknown> = Promise.resolve();
  return <T>(job: () => Promise<T>): Promise<T> => {
    const result = tail.then(job);
    tail = result.catch(() => undefined);
    return result;
  };
}
