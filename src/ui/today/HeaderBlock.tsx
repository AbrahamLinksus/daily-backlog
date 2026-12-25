import { Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import Animated from 'react-native-reanimated';

import { colors, radii, type } from '../theme/tokens';
import { HERO_TOP } from './scrollEffect';
import type { ScrollStyles } from './useScrollScene';

export interface HeaderLink {
  testID: string;
  label: string;
  onPress: () => void;
}

interface Props {
  line: string;
  count: string;
  links: HeaderLink[];
  safeTop: number;
  heroHeight: number;
  tappable: boolean;
  styles: Pick<ScrollStyles, 'pinned' | 'big'>;
  onLayout: (event: LayoutChangeEvent) => void;
}

/** Pinned while the card slides over it: room for the character, the big line, count and links. */
export function HeaderBlock(props: Props) {
  const { line, count, links, safeTop, heroHeight, tappable } = props;
  return (
    <Animated.View onLayout={props.onLayout} style={props.styles.pinned} testID="header-block">
      <View style={{ height: safeTop + HERO_TOP + heroHeight }} />
      <Animated.View
        pointerEvents={tappable ? 'box-none' : 'none'}
        style={props.styles.big}
        testID="header-words"
      >
        <Text accessibilityRole="header" style={styles.line}>
          {line}
        </Text>
        <Text style={styles.count}>{count}</Text>
        <View style={styles.links}>
          {links.map((link) => (
            <Pressable
              key={link.testID}
              accessibilityRole="button"
              onPress={link.onPress}
              style={styles.link}
              testID={link.testID}
            >
              <Text style={styles.linkText}>{link.label}</Text>
            </Pressable>
          ))}
        </View>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  line: {
    ...type.title,
    color: colors.text,
    textAlign: 'center',
    paddingTop: 12,
    paddingHorizontal: 20,
  },
  count: { ...type.count, color: colors.muted, textAlign: 'center', paddingHorizontal: 12 },
  links: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 16 },
  link: {
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: 8,
    borderRadius: radii.button,
  },
  linkText: { ...type.count, color: colors.accent, textDecorationLine: 'underline' },
});
