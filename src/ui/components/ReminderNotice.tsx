/**
 * A small line that stays while something is not right, said once by a screen reader when it comes.
 * It takes room of its own, so that it covers nothing.
 */
import { useEffect } from 'react';
import {
  AccessibilityInfo,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
  type ViewStyle,
} from 'react-native';

import { colors, type } from '../theme/tokens';

interface Props {
  message: string;
  onLayout: (event: LayoutChangeEvent) => void;
  style?: ViewStyle | undefined;
}

export function ReminderNotice({ message, onLayout, style }: Props) {
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(message);
  }, [message]);
  return (
    <View onLayout={onLayout} style={[styles.line, style]} testID="reminder-notice">
      <Text style={styles.message}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  line: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: colors.card,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  message: { ...type.small, color: colors.text, textAlign: 'center' },
});
