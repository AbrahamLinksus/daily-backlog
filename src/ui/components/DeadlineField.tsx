/** The optional deadline: a button that opens the date dialog, and Clear. */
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
  const large = useWindowDimensions().fontScale >= LARGE_TEXT;
  const shown = value === null ? scheduleText.noDeadline : longDate(value);
  // A dialog closed without a choice changes nothing.
  const pick = async () => {
    const day = await pickDate(value, null);
    if (day !== null) onChange(day);
  };
  return (
    <View style={styles.field}>
      <Text importantForAccessibility="no" style={styles.label}>
        {scheduleText.deadlineField}
      </Text>
      <View style={large ? styles.stacked : styles.row}>
        <Press
          face={styles.box}
          label={`${scheduleText.deadlineField}, ${shown}`}
          onPress={pick}
          {...(large ? {} : { style: styles.wide })}
          testID="deadline-pick"
        >
          <Text style={[styles.value, value === null && styles.none]}>{shown}</Text>
        </Press>
        {value === null ? null : (
          <Press
            face={styles.clear}
            label={scheduleText.clearDeadline}
            onPress={() => onChange(null)}
            testID="deadline-clear"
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
