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
  /** Takes no tap while something it started is under way. */
  busy?: boolean;
}

/** A second line, said when it changes unless `quiet`. */
function StatusLine({ status }: { status: NonNullable<Props['status']> }) {
  return (
    <Text
      accessibilityLiveRegion={status.quiet ? 'none' : 'polite'}
      style={[styles.note, status.bad && styles.bad]}
    >
      {status.text}
    </Text>
  );
}

interface Props {
  title: string;
  note: string;
  /** The note in the danger colour. */
  noteBad?: boolean;
  /** A note that a screen reader does not say when it changes. */
  noteQuiet?: boolean;
  /** A second line under the note, in the danger colour when `bad`. */
  /** `quiet` where the caller has it spoken itself. */
  status?: { text: string; bad: boolean; quiet?: boolean } | undefined;
  /** Left out while there is nothing to press yet. */
  action?: Action | undefined;
  testID?: string;
}

export function SettingRow({ title, note, status, action, testID, ...rest }: Props) {
  // With large text the button goes below the words, which would else break inside a word.
  const large = useWindowDimensions().fontScale >= LARGE_TEXT;
  return (
    <View style={[styles.row, large && styles.stacked]} testID={testID}>
      <View style={!large && styles.words}>
        <Text style={styles.title}>{title}</Text>
        <Text
          accessibilityLiveRegion={rest.noteQuiet ? 'none' : 'polite'}
          style={[styles.note, rest.noteBad && styles.bad]}
        >
          {note}
        </Text>
        {status ? <StatusLine status={status} /> : null}
      </View>
      {action ? (
        <Press
          busy={action.busy ?? false}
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
  bad: { color: colors.danger },
  pill: {
    minHeight: 44,
    paddingHorizontal: 12,
    borderWidth: 2,
    borderColor: colors.accent,
    borderRadius: radii.pill,
  },
  pillText: { ...type.pun, color: colors.accent },
});
