/** When an animated pack picture moves (SPEC F-6): once as it changes, and while Today scrolls. */
import { useEffect, useRef, useState } from 'react';

import type { Art } from '../../domain/packs';

/** The file does not say how long one round takes, so "once" is this long (LLD §9.6, VERIFY). */
export const PLAY_MS = 2000;
export const STOP_AFTER_MS = 140;

export function usePlaying(art: Art | null, reduced: boolean) {
  const uri = art?.kind === 'file' && art.animated ? art.uri : null;
  const [played, setPlayed] = useState<string | null>(null);
  const [scrolling, setScrolling] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    if (uri === null) return undefined;
    const done = setTimeout(() => setPlayed(uri), PLAY_MS);
    return () => {
      clearTimeout(done);
      // Coming back to this picture later plays it again.
      setPlayed(null);
    };
  }, [uri]);
  useEffect(() => () => clearTimeout(timer.current), []);

  const move = () => {
    clearTimeout(timer.current);
    if (uri !== null) setScrolling(true);
  };
  const rest = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setScrolling(false), STOP_AFTER_MS);
  };
  return {
    playing: uri !== null && !reduced && (scrolling || played !== uri),
    scrollEvents: {
      onScrollBeginDrag: move,
      onScrollEndDrag: rest,
      onMomentumScrollBegin: move,
      onMomentumScrollEnd: rest,
    },
  };
}
