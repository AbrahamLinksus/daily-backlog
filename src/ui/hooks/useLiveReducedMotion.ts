import { useSyncExternalStore } from 'react';
import { AccessibilityInfo, AppState } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

/** The setting as last heard of; null while nothing follows it. */
let known: boolean | null = null;
let stop: (() => void) | null = null;
const listeners = new Set<() => void>();

function set(reduced: boolean) {
  if (reduced === known) return;
  known = reduced;
  listeners.forEach((listener) => listener());
}

/** Counts changes and reads, so that an older read never undoes a newer answer. */
let latest = 0;

function heard(reduced: boolean) {
  latest += 1;
  set(reduced);
}

function read() {
  const turn = (latest += 1);
  // An unreadable setting leaves the last known one.
  void AccessibilityInfo.isReduceMotionEnabled().then(
    (reduced) => turn === latest && set(reduced),
    () => undefined,
  );
}

/** One pair of listeners for the whole app, however many controls ask. */
function start() {
  const changed = AccessibilityInfo.addEventListener('reduceMotionChanged', heard);
  const returned = AppState.addEventListener('change', (state) => {
    if (state === 'active') read();
  });
  return () => {
    latest += 1;
    changed.remove();
    returned.remove();
  };
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!stop) {
    stop = start();
    // Read once for all the controls; after that the phone and each return tell.
    read();
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size > 0) return;
    stop?.();
    stop = null;
    known = null;
  };
}

/**
 * Reanimated only knows the setting as it was at app start. This follows it while the app runs, and
 * reads it again on each return, as it is usually changed in Android's settings. A control drawn
 * later starts from the present setting.
 */
export function useLiveReducedMotion(): boolean {
  const atStart = useReducedMotion();
  return useSyncExternalStore(subscribe, () => known ?? atStart);
}
