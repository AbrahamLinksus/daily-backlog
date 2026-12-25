import { StyleSheet, Text, View } from 'react-native';

import { todayText } from '../../domain/text';
import { Button } from '../components/Button';
import { colors, type } from '../theme/tokens';

/** The prototype's `.left` block. */
const CORNER = 16;

/** Tasks from earlier days: a solid white block, so nothing behind the card shows through it. */
export function LeftOver({ count, onDecide }: { count: number; onDecide: () => void }) {
  return (
    <View style={styles.block} testID="left-over">
      <View style={styles.words}>
        <Text style={styles.count}>{todayText.leftOver(count)}</Text>
        <Text style={styles.from}>{todayText.fromEarlier}</Text>
      </View>
      <Button label={todayText.decide} onPress={onDecide} snug testID="left-over-decide" />
    </View>
  );
}

const styles = StyleSheet.create({
  block: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginVertical: 12,
    paddingVertical: 10,
    paddingStart: 16,
    paddingEnd: 10,
    borderRadius: CORNER,
    backgroundColor: colors.text,
  },
  words: { flexGrow: 1, flexShrink: 1 },
  count: { ...type.body, color: colors.bg },
  from: { ...type.small, color: colors.bg },
});
