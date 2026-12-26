/** A small outlined button inside a row (DESIGN.md "Pill"). */
import { StyleSheet, Text } from 'react-native';

import { Press } from '../../components/Press';
import { colors, radii, type } from '../../theme/tokens';

interface Props {
  text: string;
  /** What a screen reader says: the word and what it is about. */
  label: string;
  testID: string;
  onPress: () => void | Promise<unknown>;
  /** For a button that is on or off, as Mirror. */
  selected?: boolean;
  busy?: boolean;
  /** Shares the width of its line. */
  grow: boolean;
}

export function Pill({ text, label, testID, onPress, selected, busy = false, grow }: Props) {
  return (
    <Press
      busy={busy}
      face={[styles.pill, selected && styles.on, !grow && styles.snug]}
      label={label}
      onPress={onPress}
      {...(selected === undefined ? {} : { state: { selected } })}
      {...(grow ? { style: styles.grow } : {})}
      testID={testID}
    >
      <Text style={[styles.text, selected && styles.onText]}>{text}</Text>
    </Press>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  /** In a column the face would else take the spare height and hide its word. */
  snug: { flexGrow: 0 },
  pill: {
    minHeight: 44,
    paddingHorizontal: 8,
    paddingVertical: 8,
    borderWidth: 2,
    borderColor: colors.accent,
    borderRadius: radii.pill,
  },
  on: { backgroundColor: colors.accent },
  text: { ...type.pun, color: colors.accent, textAlign: 'center' },
  onText: { color: colors.bg },
});
