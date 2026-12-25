import { StyleSheet, Text, View } from 'react-native';

import { colors, type } from '../theme/tokens';
import { TRIAL_WORDS } from './sample';

/** Looks only: the trial screen has no other tab, so screen readers hear each as switched off. */
export function TabBar({ side, safeBottom }: { side: number; safeBottom: number }) {
  return (
    <View
      style={[
        styles.bar,
        { paddingHorizontal: Math.max(16, side), paddingBottom: 12 + safeBottom },
      ]}
      testID="tab-bar"
    >
      {TRIAL_WORDS.tabs.map((name, index) => (
        <View
          key={name}
          accessible
          accessibilityRole="tab"
          accessibilityLabel={name}
          accessibilityState={{ selected: index === 0, disabled: true }}
          style={styles.tab}
        >
          <Text style={[styles.text, index === 0 && styles.on]}>{name}</Text>
          <View style={[styles.underline, index === 0 && styles.underlineOn]} />
        </View>
      ))}
      <View style={styles.spacer} />
      <PlusMark />
    </View>
  );
}

export function PlusMark() {
  return (
    <View
      accessible
      accessibilityRole="button"
      accessibilityLabel={TRIAL_WORDS.add}
      accessibilityState={{ disabled: true }}
      style={styles.plus}
    >
      <View style={styles.across} />
      <View style={styles.down} />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingTop: 8,
    backgroundColor: colors.card,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  tab: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 10, gap: 4 },
  text: { ...type.body, color: colors.muted },
  on: { color: colors.text },
  underline: { height: 3 },
  underlineOn: { backgroundColor: colors.accent },
  spacer: { flex: 1 },
  plus: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  across: {
    position: 'absolute',
    width: 22,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.bg,
  },
  down: { position: 'absolute', width: 4, height: 22, borderRadius: 2, backgroundColor: colors.bg },
});
