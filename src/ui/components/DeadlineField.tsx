/** The optional deadline, and the box for any value that is chosen in a dialog. */
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import type { Day } from '../../domain/dates';
import { longDate, scheduleText } from '../../domain/text';
import { useDialogs } from '../hooks/useDialogs';
import { colors, LARGE_TEXT, radii, type } from '../theme/tokens';
import { Press } from './Press';

interface Props {
  value: Day | null;
  onChange: (day: Day | null) => void;
}

export function DeadlineField({ value, onChange }: Props) {
  const { pickDate } = useDialogs();
  // A dialog closed without a choice changes nothing.
  const pick = async () => {
    const day = await pickDate(value, null);
    if (day !== null) onChange(day);
  };
  return (
    <PickerField
      empty={scheduleText.noDeadline}
      label={scheduleText.deadlineField}
      onClear={{ label: scheduleText.clearDeadline, run: () => onChange(null) }}
      onPick={pick}
      testID="deadline"
      value={value === null ? null : longDate(value)}
    />
  );
}

interface FieldProps {
  label: string;
  /** Null shows `empty`, and nothing to clear. */
  value: string | null;
  empty: string;
  onPick: () => Promise<void>;
  /** Without it there is no Clear. `label` is what a screen reader hears. */
  onClear?: { label: string; run: () => void };
  /** The buttons are `<testID>-pick` and `<testID>-clear`. */
  testID: string;
}

/** A value chosen in a dialog: a box that opens it, and Clear. */
export function PickerField({ label, value, empty, onPick, onClear, testID }: FieldProps) {
  const large = useWindowDimensions().fontScale >= LARGE_TEXT;
  const shown = value ?? empty;
  return (
    <View style={styles.field}>
      <Text importantForAccessibility="no" style={styles.label}>
        {label}
      </Text>
      <View style={large ? styles.stacked : styles.row}>
        <Press
          face={styles.box}
          label={`${label}, ${shown}`}
          onPress={onPick}
          {...(large ? {} : { style: styles.wide })}
          testID={`${testID}-pick`}
        >
          <Text style={[styles.value, value === null && styles.none]}>{shown}</Text>
        </Press>
        {value === null || !onClear ? null : (
          <Press
            face={styles.clear}
            label={onClear.label}
            onPress={onClear.run}
            testID={`${testID}-clear`}
          >
            <Text style={styles.clearText}>{scheduleText.clear}</Text>
          </Press>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 6 },
  label: { ...type.body, color: colors.text },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stacked: { gap: 8 },
  wide: { flexGrow: 1 },
  box: {
    minHeight: 52,
    alignItems: 'flex-start',
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: colors.bg,
    borderWidth: 2,
    borderColor: colors.control,
    borderRadius: radii.button,
  },
  value: { ...type.body, color: colors.text },
  none: { color: colors.muted },
  clear: { paddingHorizontal: 8, borderRadius: radii.button },
  clearText: { ...type.count, color: colors.accent, textDecorationLine: 'underline' },
});
