/**
 * What stands in the card: the line about an empty Notion, left over, the list or a way to fill it,
 * and the review link.
 */
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { todayText } from '../../domain/text';
import { emptyNotionText } from '../../domain/textSync';
import { Button } from '../components/Button';
import { Press } from '../components/Press';
import { IGNORED } from '../components/useOnce';
import { useSettled } from '../sheets/task/useSettled';
import { colors, radii, rowTextShadow, type } from '../theme/tokens';
import { LeftOver } from './LeftOver';

interface Props {
  earlier: number;
  /** Stays in place when empty, so that a first task slides in too. */
  list: ReactNode;
  empty: boolean;
  /** Undefined unless Today has to point to the question about an empty Notion (D-94). */
  onAnswerInBacklog: (() => void) | undefined;
  /** Undefined on wide windows, where the backlog stands beside Today. */
  onPickFromBacklog: (() => void) | undefined;
  onReview: () => void;
}

/** Only the way to the question: Keep and Remove stand in Backlog. */
function EmptyNotionLine({ onPress }: { onPress: () => void }) {
  // It comes up by itself, so a tap meant for what was there before goes nowhere.
  const settled = useSettled();
  return (
    <View style={styles.top}>
      <Press
        face={styles.face}
        flush
        onPress={() => (settled() ? onPress() : IGNORED)}
        testID="today-empty-notion"
      >
        <Text style={styles.link}>{emptyNotionText.onToday}</Text>
      </Press>
    </View>
  );
}

export function TodayContent({ earlier, list, empty, onReview, ...props }: Props) {
  const { onAnswerInBacklog, onPickFromBacklog } = props;
  return (
    <>
      {onAnswerInBacklog ? <EmptyNotionLine onPress={onAnswerInBacklog} /> : null}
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
  top: { alignItems: 'center' },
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
