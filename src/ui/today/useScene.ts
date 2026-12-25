import { useMemo } from 'react';

import { buildScene, type PictureSize, type Scene } from './scrollEffect';

interface Measured {
  area: { width: number; height: number };
  helloH: number;
  safeTop: number;
  windowHeight: number;
  wide: boolean;
}

/** Null until the panel and the header block have been measured. */
export function useScene(measured: Measured, picture: PictureSize): Scene | null {
  const { area, helloH, safeTop, windowHeight, wide } = measured;
  const { width: P, height: V } = area;
  const { nw, nh } = picture;
  return useMemo(
    () =>
      P && V && helloH && nw && nh
        ? buildScene({ P, V, helloH, safeTop, windowHeight, wide }, { nw, nh })
        : null,
    [P, V, helloH, safeTop, windowHeight, wide, nw, nh],
  );
}
