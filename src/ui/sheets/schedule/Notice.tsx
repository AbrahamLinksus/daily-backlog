/** A line in red that a screen reader says when it appears. */
import { useEffect } from 'react';
import { AccessibilityInfo, StyleSheet, Text } from 'react-native';

import { colors, type } from '../../theme/tokens';

export function Notice({ message }: { message: string }) {
  useEffect(() => AccessibilityInfo.announceForAccessibility(message), [message]);
  return (
    <Text accessibilityRole="alert" style={styles.alert}>
      {message}
    </Text>
  );
}

const styles = StyleSheet.create({ alert: { ...type.body, color: colors.danger } });
