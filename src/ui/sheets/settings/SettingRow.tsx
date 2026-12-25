/** A setting's words with one button. */
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { Press } from '../../components/Press';
import { colors, LARGE_TEXT, radii, type } from '../../theme/tokens';

interface Action {
  text: string;
  /** What a screen reader says for the button. */
  label: string;
  onPress: () => void | Promise<unknown>;
  testID: string;
}

interface Props {
  title: string;
  note: string;
  /** Left out while there is nothing to press yet. */
  action?: Action | undefined;
  testID?: string;
}

export function SettingRow({ title, note, action, testID }: Props) {
  // With large text the button goes below the words, which would else break inside a word.
  const large = useWindowDimensions().fontScale >= LARGE_TEXT;
  return (
    <View style={[styles.row, large && styles.stacked]} testID={testID}>
      <View style={!large && styles.words}>
        <Text style={styles.title}>{title}</Text>
        <Text accessibilityLiveRegion="polite" style={styles.note}>
          {note}
        </Text>
      </View>
      {action ? (
        <Press
          face={[styles.pill, large && styles.snug]}
          label={action.label}
          onPress={action.onPress}
          testID={action.testID}
        >
          <Text style={styles.pillText}>{action.text}</Text>
        </Press>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 60,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  stacked: { flexDirection: 'column', alignItems: 'flex-start' },
  /** In the column the face would else take the spare height and hide its word. */
  snug: { flexGrow: 0 },
  words: { flex: 1 },
  title: { ...type.body, color: colors.text },
  note: { ...type.small, color: colors.muted },
  pill: {
    minHeight: 44,
    paddingHorizontal: 12,
    borderWidth: 2,
    borderColor: colors.accent,
    borderRadius: radii.pill,
  },
  pillText: { ...type.pun, color: colors.accent },
});
