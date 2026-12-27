/** A line in red that a screen reader says when it appears. */
import { useEffect } from 'react';
import { AccessibilityInfo, StyleSheet, Text, type StyleProp, type TextStyle } from 'react-native';

import { colors, type } from '../theme/tokens';

interface Props {
  message: string;
  style?: StyleProp<TextStyle>;
}

export function Notice({ message, style }: Props) {
  useEffect(() => AccessibilityInfo.announceForAccessibility(message), [message]);
  return (
    <Text accessibilityRole="alert" style={[styles.alert, style]}>
      {message}
    </Text>
  );
}

const styles = StyleSheet.create({ alert: { ...type.body, color: colors.danger } });
