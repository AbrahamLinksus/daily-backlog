/** Ends a played sound when the sheet closes or is covered, and when the app is left. */
import { useCallback, useContext, useEffect } from 'react';
import { AppState } from 'react-native';

import { useServices } from '../../services';
import { SheetOnTop } from '../SheetContext';

export function useStopSound(): () => void {
  const { characters } = useServices();
  const onTop = useContext(SheetOnTop);
  // A stop that fails leaves a sound of 10 seconds at most: there is nothing to say.
  const stop = useCallback(() => void characters.stopSound().catch(() => undefined), [characters]);
  useEffect(() => {
    const changed = AppState.addEventListener('change', (state) => {
      if (state !== 'active') stop();
    });
    return () => {
      changed.remove();
      stop();
    };
  }, [stop]);
  useEffect(() => {
    if (!onTop) stop();
  }, [onTop, stop]);
  return stop;
}
