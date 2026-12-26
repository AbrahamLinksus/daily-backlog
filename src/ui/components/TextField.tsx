/** A labelled text box (prototype). */
import { useState, type ComponentRef, type Ref } from 'react';
import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';

import { colors, radii, type } from '../theme/tokens';

interface Props {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  /** A line under the box, such as a character count. */
  note?: string;
  multiline?: boolean;
  autoFocus?: boolean;
  onSubmitEditing?: NonNullable<TextInputProps['onSubmitEditing']>;
  /** The box was left, or its enter key pressed. */
  onEndEditing?: NonNullable<TextInputProps['onEndEditing']>;
  maxLength?: number;
  /** `submit` keeps the keyboard open after its enter key. */
  submitBehavior?: NonNullable<TextInputProps['submitBehavior']>;
  /** To focus the box again. */
  ref?: Ref<ComponentRef<typeof TextInput>>;
  testID?: string;
}

export function TextField({ label, note, multiline = false, ...input }: Props) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.field}>
      {/* The box carries the label for a screen reader. */}
      <Text importantForAccessibility="no" style={styles.label}>
        {label}
      </Text>
      <TextInput
        {...input}
        accessibilityLabel={label}
        cursorColor={colors.accent}
        multiline={multiline}
        onBlur={() => setFocused(false)}
        onFocus={() => setFocused(true)}
        style={[styles.box, multiline && styles.tall, focused && styles.focused]}
      />
      {note ? <Text style={styles.note}>{note}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 6 },
  label: { ...type.body, color: colors.text },
  box: {
    ...type.body,
    color: colors.text,
    minHeight: 52,
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: colors.bg,
    borderWidth: 2,
    borderColor: colors.control,
    borderRadius: radii.button,
  },
  tall: { minHeight: 76, textAlignVertical: 'top' },
  focused: { borderColor: colors.accent },
  note: { ...type.small, color: colors.muted },
});
