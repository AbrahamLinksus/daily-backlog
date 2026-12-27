/** The card a sheet sits in: it rises from the bottom and scrolls when its content is tall. */
import { useEffect, type ReactNode } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useLiveReducedMotion } from '../hooks/useLiveReducedMotion';
import { durations, timing } from '../theme/motion';
import { colors, radii } from '../theme/tokens';
import { SheetReveal } from './SheetContext';
import { useReveal } from './useReveal';

const RISE = 60;
/** From this width the card stands in the middle, rounded all round. */
const FLOATING_FROM = 600;

function useRise() {
  const reduced = useLiveReducedMotion();
  const below = useSharedValue(reduced ? 0 : RISE);
  useEffect(() => {
    below.value = reduced ? 0 : timing(0, durations.toast);
  }, [reduced, below]);
  return useAnimatedStyle(() => ({ transform: [{ translateY: below.value }] }));
}

interface Props {
  hidden: boolean;
  /** True for a moment after the discard question, so that a double tap presses nothing here. */
  still?: boolean;
  children: ReactNode;
}

export function SheetCard({ hidden, still = false, children }: Props) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const rise = useRise();
  const floating = width >= FLOATING_FROM;
  const { reveal, watch } = useReveal(insets.bottom);
  return (
    <Animated.View
      accessibilityViewIsModal={!hidden}
      importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}
      pointerEvents={still ? 'none' : 'auto'}
      style={[styles.card, floating && styles.floating, hidden && styles.hidden, rise]}
      testID="sheet-card"
    >
      <ScrollView
        {...watch}
        contentContainerStyle={[styles.content, { paddingBottom: 24 + insets.bottom }]}
        keyboardShouldPersistTaps="handled"
        testID="sheet-scroll"
      >
        <SheetReveal.Provider value={reveal}>{children}</SheetReveal.Provider>
      </ScrollView>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: '100%',
    maxWidth: 600,
    maxHeight: '92%',
    flexShrink: 1,
    backgroundColor: colors.card,
    borderTopLeftRadius: radii.card,
    borderTopRightRadius: radii.card,
  },
  floating: { marginVertical: 'auto', borderRadius: radii.card },
  hidden: { display: 'none' },
  content: { paddingTop: 22, paddingHorizontal: 20, gap: 16 },
});
