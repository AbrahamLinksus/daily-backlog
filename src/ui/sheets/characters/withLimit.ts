/** Time limits for calls and files that may never answer. */
import { AppState } from 'react-native';

/** A call into the packs that has not answered by now is given up. */
export const ANSWER_LIMIT_MS = 10_000;

export class NoAnswerError extends Error {
  override name = 'NoAnswerError';
}

/**
 * Calls `over` after `ms` on screen. Android holds timers while the app is away, so the limit
 * stops then and starts over on return. Answers how to end it.
 */
export function startLimit(ms: number, over: () => void): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const stop = () => clearTimeout(timer);
  const changed = AppState.addEventListener('change', (state) =>
    state === 'active' ? start() : stop(),
  );
  const end = () => {
    stop();
    changed.remove();
  };
  const start = () => {
    stop();
    timer = setTimeout(() => {
      end();
      over();
    }, ms);
  };
  start();
  return end;
}

/** `call`, or `NoAnswerError` after the limit. The call itself cannot be stopped and may still end. */
export function withLimit<T>(call: Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const end = startLimit(ANSWER_LIMIT_MS, () => reject(new NoAnswerError()));
    void call.then(resolve, reject).finally(end);
  });
}
