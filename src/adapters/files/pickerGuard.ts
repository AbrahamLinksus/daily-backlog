/** How long after the app is back in front a picker's answer may still be on its way. */
export const ANSWER_WAIT_MS = 1_500;

/**
 * One file or folder picker at a time, for all of them together. While one is open, a second is
 * not launched and answers null, as for a closed picker: the libraries keep one callback, so a
 * second launch would leave the first waiting for ever.
 *
 * Android can destroy the activity under a picker, and then its answer never comes. A picker covers
 * the app, so an app that stays in front has none open, and the guard frees itself. The old pick is
 * left unsettled: a late answer still reaches its own caller.
 */
export class PickerGuard {
  private holder: symbol | null = null;
  private release: ReturnType<typeof setTimeout> | undefined;

  async run(pick: () => Promise<string | null>): Promise<string | null> {
    if (this.holder) return null;
    const token = Symbol();
    this.holder = token;
    try {
      return await pick();
    } finally {
      this.free(token);
    }
  }

  /** Told of every change of the app's state (React Native's `AppState`). */
  appStateChanged(state: string): void {
    clearTimeout(this.release);
    const token = this.holder;
    if (state !== 'active' || !token) return;
    this.release = setTimeout(() => this.free(token), ANSWER_WAIT_MS);
  }

  /** Only the pick that holds the guard frees it, never an older one. */
  private free(token: symbol): void {
    if (this.holder === token) this.holder = null;
  }
}
