/** A full day: choose another, or add it all the same. It never blocks (US-07). */
import { useEffect } from 'react';
import { AccessibilityInfo, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { scheduleText } from '../../../domain/text';
import { Button } from '../../components/Button';
import { colors, LARGE_TEXT, radii, type } from '../../theme/tokens';

/** Below this width two buttons do not fit side by side (prototype). */
const STACKED_BELOW = 350;

interface Props {
  /** "Friday already has 5 tasks" */
  heading: string;
  onAnother: () => void;
  onAnyway: () => void | Promise<unknown>;
  /** True while there is nothing to add. */
  disabled?: boolean;
}

export function FullDayWarning({ heading, onAnother, onAnyway, disabled = false }: Props) {
  const window = useWindowDimensions();
  const stacked = window.width < STACKED_BELOW || window.fontScale >= LARGE_TEXT;
  useEffect(() => AccessibilityInfo.announceForAccessibility(heading), [heading]);
  return (
    <View style={styles.box} testID="full-day">
      <Text accessibilityRole="header" style={styles.heading}>
        {heading}
      </Text>
      <Text style={styles.hint}>{scheduleText.fullDayHint}</Text>
      <View style={stacked ? styles.column : styles.row} testID="full-day-buttons">
        <View style={!stacked && styles.half}>
          <Button label={scheduleText.pickAnotherDay} onPress={onAnother} testID="pick-another" />
        </View>
        <View style={!stacked && styles.half}>
          <Button
            disabled={disabled}
            label={scheduleText.addAnyway}
            onPress={onAnyway}
            outline
            testID="add-anyway"
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    gap: 12,
    padding: 14,
    borderWidth: 2,
    borderColor: colors.accent,
    borderRadius: radii.button,
  },
  heading: { ...type.miniTitle, color: colors.text },
  hint: { ...type.body, color: colors.text },
  row: { flexDirection: 'row', gap: 10 },
  column: { gap: 10 },
  half: { flex: 1 },
});
