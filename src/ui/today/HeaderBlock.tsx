import { StyleSheet, Text, useWindowDimensions, View, type LayoutChangeEvent } from 'react-native';
import Animated from 'react-native-reanimated';

import { Press } from '../components/Press';
import { colors, LARGE_TEXT, radii, type } from '../theme/tokens';
import { GearButton } from './GearButton';
import { HERO_TOP } from './scrollEffect';
import type { ScrollStyles } from './useScrollScene';

export interface HeaderWords {
  line: string;
  status: string;
  /** "Call it a day" or the way back; null when there is neither. */
  link: { testID: string; label: string; onPress: () => Promise<unknown> } | null;
  onSettings: () => void;
  /** The line and link are not known yet: they keep their room, unseen. */
  unread?: boolean;
}

interface Props extends HeaderWords {
  safeTop: number;
  heroHeight: number;
  tappable: boolean;
  styles: Pick<ScrollStyles, 'pinned' | 'big'>;
  onLayout: (event: LayoutChangeEvent) => void;
}

/** Pinned while the card slides over it: gear, room for the character, line, count and link. */
export function HeaderBlock(props: Props) {
  const { line, status, link, safeTop, heroHeight, tappable, unread = false } = props;
  // With large text the link goes under the count, with more room before the card.
  const stacked = useWindowDimensions().fontScale >= LARGE_TEXT;
  const touch = tappable ? 'box-none' : 'none';
  return (
    <Animated.View onLayout={props.onLayout} style={props.styles.pinned} testID="header-block">
      <Animated.View
        pointerEvents={touch}
        style={[styles.gear, { top: safeTop + 10 }, props.styles.big]}
      >
        <GearButton onPress={props.onSettings} />
      </Animated.View>
      <View style={{ height: safeTop + HERO_TOP + heroHeight }} />
      <Animated.View pointerEvents={touch} style={props.styles.big} testID="header-words">
        <View
          importantForAccessibility={unread ? 'no-hide-descendants' : 'auto'}
          pointerEvents={unread ? 'none' : 'box-none'}
          style={unread && styles.unseen}
          testID="header-text"
        >
          <Text accessibilityRole="header" style={styles.line}>
            {line}
          </Text>
          <View style={[styles.status, stacked && styles.stacked]} testID="header-status">
            <Text style={styles.count}>{status}</Text>
            {/* One button for both, so that a double tap cannot call it a day and take it back. */}
            {link ? (
              <Press
                face={styles.face}
                label={link.label}
                onPress={link.onPress}
                ripple={colors.accent}
                testID={link.testID}
              >
                <Text style={styles.linkText}>{link.label}</Text>
              </Press>
            ) : null}
          </View>
        </View>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  gear: { position: 'absolute', right: 12, zIndex: 1 },
  unseen: { opacity: 0 },
  line: {
    ...type.title,
    color: colors.text,
    textAlign: 'center',
    paddingTop: 12,
    paddingHorizontal: 20,
  },
  status: {
    // As high without the link as with it (48 and the padding), so that the list does not jump.
    minHeight: 56,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    columnGap: 8,
    paddingHorizontal: 12,
    paddingBottom: 8,
  },
  stacked: { flexDirection: 'column', flexWrap: 'nowrap', paddingBottom: 16 },
  count: { ...type.count, color: colors.muted, textAlign: 'center' },
  // It never takes spare height (see `snug` in Button).
  face: { flexGrow: 0, minHeight: 48, paddingHorizontal: 8, borderRadius: radii.row },
  linkText: {
    ...type.count,
    color: colors.accent,
    textDecorationLine: 'underline',
    textAlign: 'center',
  },
});
