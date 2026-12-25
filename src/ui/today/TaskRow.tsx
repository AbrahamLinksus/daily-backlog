import { StyleSheet, Text, View } from 'react-native';

import { colors, rowTextShadow, type } from '../theme/tokens';
import type { SampleRow } from './sample';

/**
 * Text and ticks are never see-through, and every word is white, because the character shows
 * through the card behind it. The right fifth stays free of the title.
 */
export function TaskRow({ row, first }: { row: SampleRow; first: boolean }) {
  return (
    <View
      accessible
      accessibilityRole="checkbox"
      accessibilityState={{ checked: row.done }}
      accessibilityLabel={row.meta ? `${row.title}, ${row.meta}` : row.title}
      style={[styles.row, !first && styles.divided]}
      testID={row.id}
    >
      <View style={styles.tickArea}>
        <View style={[styles.tick, row.done && styles.ticked]} />
      </View>
      <View style={styles.name}>
        <Text style={[styles.title, row.done && styles.done]}>{row.title}</Text>
        {row.meta ? <Text style={styles.meta}>{row.meta}</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 58 },
  divided: { borderTopWidth: 1, borderTopColor: colors.line },
  tickArea: {
    width: 48,
    height: 48,
    marginLeft: -11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tick: { width: 26, height: 26, borderRadius: 13, borderWidth: 3, borderColor: colors.muted },
  ticked: { backgroundColor: colors.accent, borderColor: colors.accent },
  name: { flex: 1, paddingVertical: 8, paddingLeft: 6, paddingRight: '20%' },
  title: { ...type.body, ...rowTextShadow, color: colors.text },
  done: { textDecorationLine: 'line-through' },
  meta: { ...type.small, ...rowTextShadow, color: colors.text },
});
