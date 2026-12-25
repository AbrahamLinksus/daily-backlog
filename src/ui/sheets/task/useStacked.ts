import { useWindowDimensions } from 'react-native';

import { LARGE_TEXT } from '../../theme/tokens';

/** Below this width two buttons do not fit side by side (prototype). */
const STACKED_BELOW = 350;

/** True where a sheet's button pairs stand one above the other: narrow, or large text. */
export function useStacked(): boolean {
  const { width, fontScale } = useWindowDimensions();
  return width < STACKED_BELOW || fontScale >= LARGE_TEXT;
}
