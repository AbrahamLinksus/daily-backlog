import { StyleSheet, Text } from 'react-native';

import { colors, radii, type } from '../theme/tokens';
import { Press } from './Press';

interface Props {
  label: string;
  /** For screen readers and the emulator checks, when the label alone says too little. */
  spoken?: string;
  testID: string;
  onPress: () => void | Promise<unknown>;
  disabled?: boolean;
  busy?: boolean;
  outline?: boolean;
}

export function Button({ label, spoken, outline, ...press }: Props) {
  return (
    <Press
      {...press}
      label={spoken ?? label}
      face={[styles.button, outline && styles.outline]}
      ripple={outline ? colors.text : colors.bg}
    >
      <Text style={[styles.text, outline && styles.outlineText]}>{label}</Text>
    </Press>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 52,
    borderRadius: radii.button,
    paddingHorizontal: 18,
    paddingVertical: 12,
    backgroundColor: colors.accent,
  },
  outline: { backgroundColor: 'transparent', borderWidth: 2, borderColor: colors.control },
  text: { ...type.button, color: colors.bg, textAlign: 'center' },
  outlineText: { color: colors.text },
});
