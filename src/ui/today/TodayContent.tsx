/** What stands in the card: left over, the list or a way to fill it, and the review link. */
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { todayText } from '../../domain/text';
import { Button } from '../components/Button';
import { Press } from '../components/Press';
import { colors, radii, rowTextShadow, type } from '../theme/tokens';
import { LeftOver } from './LeftOver';

interface Props {
  earlier: number;
  /** Stays in place when empty, so that a first task slides in too. */
  list: ReactNode;
  empty: boolean;
  /** Undefined on wide windows, where the backlog stands beside Today. */
  onPickFromBacklog: (() => void) | undefined;
  onReview: () => void;
}

export function TodayContent({ earlier, list, empty, onPickFromBacklog, onReview }: Props) {
  return (
    <>
      {earlier > 0 ? <LeftOver count={earlier} onDecide={onReview} /> : null}
      {list}
      {empty ? (
        <View style={styles.empty} testID="today-empty">
          <Text style={styles.words}>{todayText.empty}</Text>
          {onPickFromBacklog ? (
            <Button
              label={todayText.pickFromBacklog}
              onPress={onPickFromBacklog}
              snug
              testID="today-pick-backlog"
            />
          ) : null}
        </View>
      ) : null}
      <View style={styles.foot}>
        <Press face={styles.face} onPress={onReview} testID="today-review">
          <Text style={styles.link}>{todayText.review}</Text>
        </Press>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  empty: { alignItems: 'center', gap: 16, paddingVertical: 32, paddingHorizontal: 12 },
  words: { ...type.body, ...rowTextShadow, color: colors.text, textAlign: 'center' },
  foot: { alignItems: 'center', marginTop: 12 },
  // `flexGrow: 0` for the same reason as `snug`.
  face: { flexGrow: 0, minHeight: 48, paddingHorizontal: 8, borderRadius: radii.row },
  /** White, not orange: the character can stand behind it. */
  link: {
    ...type.count,
    ...rowTextShadow,
    color: colors.text,
    textDecorationLine: 'underline',
    textAlign: 'center',
  },
});
