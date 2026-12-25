import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import type { Now } from '../../domain/dates';
import { useServices, type Services } from '../services';

const MINUTE_MS = 60_000;

/** Follows the clock: a new value when the minute or the day it shows has changed. */
function createTicker(clock: Services['clock']) {
  const listeners = new Set<() => void>();
  let shown: Now | null = null;
  let stop: (() => void) | null = null;
  const read = () => {
    const now = clock.now();
    if (shown?.day !== now.day || shown.time !== now.time) shown = now;
    return shown;
  };
  const tick = () => listeners.forEach((listener) => listener());

  const start = () => {
    let timer: ReturnType<typeof setTimeout>;
    // To the start of the next minute, which is also when midnight comes.
    const wait = () => {
      timer = setTimeout(
        () => {
          tick();
          wait();
        },
        MINUTE_MS - (clock.now().ms % MINUTE_MS),
      );
    };
    wait();
    // Timers stand still in the background, and the clock or time zone may have been changed.
    const returned = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      clearTimeout(timer);
      tick();
      wait();
    });
    return () => {
      clearTimeout(timer);
      returned.remove();
    };
  };

  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    stop ??= start();
    return () => {
      listeners.delete(listener);
      if (listeners.size > 0) return;
      stop?.();
      stop = null;
    };
  };
  return { read, subscribe };
}

/** One per clock, so that two screens never show different days. */
const tickers = new WeakMap<Services['clock'], ReturnType<typeof createTicker>>();

/** Updates each minute, at midnight and on return to the app (LLD §9.1). */
export function useNow(): Now {
  const { clock } = useServices();
  const ticker = tickers.get(clock) ?? createTicker(clock);
  tickers.set(clock, ticker);
  return useSyncExternalStore(ticker.subscribe, ticker.read);
}
