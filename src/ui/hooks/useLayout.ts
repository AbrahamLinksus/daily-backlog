import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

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
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  // The page stops short of what the system draws at the sides, and Today measures what is left.
  const { gutter } = layoutFor(width - insets.left - insets.right);
  const { wide, dayColumns } = layoutFor(width);
  return { wide, dayColumns, gutter: wide ? PANEL_GUTTER : gutter };
}
