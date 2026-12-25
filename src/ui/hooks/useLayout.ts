import { useWindowDimensions } from 'react-native';

import { sideGap } from '../today/scrollEffect';

const WIDE_FROM = 1200;
const THREE_COLUMNS_BELOW = 350;
/** Backlog and Week on wide windows (LLD §9.6); Today measures its own panel. */
const PANEL_GUTTER = 12;

export interface Layout {
  wide: boolean;
  gutter: number;
  dayColumns: 3 | 4;
}

export function layoutFor(width: number): Layout {
  const wide = width >= WIDE_FROM;
  return {
    wide,
    gutter: wide ? PANEL_GUTTER : sideGap(width, false),
    dayColumns: width < THREE_COLUMNS_BELOW ? 3 : 4,
  };
}

export function useLayout(): Layout {
  return layoutFor(useWindowDimensions().width);
}
