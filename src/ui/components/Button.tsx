import { Pressable, StyleSheet, Text } from 'react-native';

import { colors } from '../theme/tokens';

interface Props {
  label: string;
  /** For screen readers and the emulator checks, when the label alone says too little. */
  spoken?: string;
  testID: string;
  onPress: () => void;
  disabled?: boolean;
  outline?: boolean;
}

export function Button({ label, spoken, testID, onPress, disabled = false, outline }: Props) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={spoken ?? label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        styles.button,
        outline && styles.outline,
        (disabled || pressed) && styles.dimmed,
      ]}
    >
      <Text style={[styles.text, outline && styles.outlineText]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 52,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accent,
  },
  outline: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.accent },
  dimmed: { opacity: 0.5 },
  text: { color: colors.bg, fontSize: 18, fontWeight: '700', textAlign: 'center' },
  outlineText: { color: colors.text },
});
