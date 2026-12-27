/** The question about an empty Notion: Keep, or the risky Remove. */
import { StyleSheet, Text, View, type ViewStyle } from 'react-native';

import { emptyNotionText, syncText } from '../../domain/textSync';
import { Answers } from '../sheets/Question';
import { useSettled } from '../sheets/task/useSettled';
import { colors, radii, type } from '../theme/tokens';
import { IGNORED } from './useOnce';

interface Props {
  message: string;
  /** While an answer or a sync is under way. */
  busy: boolean;
  onKeep: () => void | Promise<unknown>;
  onRemove: () => void | Promise<unknown>;
  style?: ViewStyle;
}

export function SyncNotice({ message, busy, onKeep, onRemove, style }: Props) {
  // It comes up by itself, so a tap meant for what was there before answers nothing.
  const settled = useSettled();
  const guarded = (answer: Props['onKeep']) => () => (settled() ? answer() : IGNORED);
  return (
    <View style={[styles.card, style]} testID="sync-question">
      <Text style={styles.message}>{message}</Text>
      <Answers
        busy={busy}
        risky={{ label: emptyNotionText.remove, onPress: guarded(onRemove), testID: 'sync-remove' }}
        safe={{ label: emptyNotionText.keep, onPress: guarded(onKeep), testID: 'sync-keep' }}
        testID="sync-answers"
      />
      {/* The buttons do not dim, so this is the sign that they wait. */}
      {busy ? <Text style={styles.waiting}>{syncText.syncing}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: 12,
    padding: 18,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.control,
    borderRadius: radii.card,
  },
  message: { ...type.body, color: colors.text },
  waiting: { ...type.small, color: colors.muted },
});
