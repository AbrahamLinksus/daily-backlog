import { StyleSheet, Text, useWindowDimensions } from 'react-native';
import Animated from 'react-native-reanimated';

import { colors, type } from '../theme/tokens';
import { barHeight } from './scrollEffect';
import type { ScrollStyles } from './useScrollScene';

const MAX_TEXT_SCALE = 1.3;
const TOP = 12;
/** Larger text takes the room from above, so that the count stays clear of the card below. */
const TOP_LARGE_TEXT = 4;

interface Props {
  line: string;
  count: string;
  safeTop: number;
  side: number;
  style: ScrollStyles['small'];
  /** True once the big line has faded, which screen readers then no longer read. */
  spoken: boolean;
}

/** A copy of the big line, so screen readers skip it while that one shows. */
export function SmallHeader({ line, count, safeTop, side, style, spoken }: Props) {
  const top = useWindowDimensions().fontScale > 1 ? TOP_LARGE_TEXT : TOP;
  return (
    <Animated.View
      importantForAccessibility={spoken ? 'auto' : 'no-hide-descendants'}
      pointerEvents="none"
      style={[
        styles.bar,
        { height: barHeight(safeTop), paddingTop: safeTop + top, paddingHorizontal: side + 4 },
        style,
      ]}
      testID="small-header"
    >
      <Text maxFontSizeMultiplier={MAX_TEXT_SCALE} numberOfLines={1} style={styles.line}>
        {line}
      </Text>
      <Text maxFontSizeMultiplier={MAX_TEXT_SCALE} numberOfLines={1} style={styles.count}>
        {count}
      </Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  bar: { position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: colors.page },
  line: { ...type.miniTitle, color: colors.text },
  count: { ...type.small, color: colors.muted },
});
