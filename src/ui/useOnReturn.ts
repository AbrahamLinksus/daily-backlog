import { useEffect } from 'react';
import { AppState } from 'react-native';

/** Calls `back` each time the app returns to the front. `back` must keep its identity. */
export function useOnReturn(back: () => unknown): void {
  useEffect(() => {
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') void back();
    });
    return () => listener.remove();
  }, [back]);
}
