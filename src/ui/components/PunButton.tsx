/** A pun with the plain action under it (SPEC F-7). Screen readers hear the action and the task. */
import { StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native';

import { spokenAction } from '../../domain/text';
import { colors, radii, type } from '../theme/tokens';
import { Press } from './Press';

interface Props {
  pun: string;
  /** The plain action, as `plainAction` gives it. */
  action: string;
  /** The task's title, read aloud after the action. */
  title: string;
  onPress: () => void | Promise<unknown>;
  testID?: string;
  disabled?: boolean;
  busy?: boolean;
  /** `pill` inside a row, `primary` for a sheet's main button, `ghost` for its other choices. */
  look?: 'pill' | 'primary' | 'ghost';
  style?: StyleProp<ViewStyle>;
}

export function PunButton({ pun, action, title, look = 'pill', ...press }: Props) {
  const ink = INK[look];
  return (
    <Press
      {...press}
      style={[styles.grow, press.style]}
      label={spokenAction(action, title)}
      face={faces[look]}
      ripple={ink}
    >
      <Text style={[look === 'pill' ? styles.smallPun : styles.pun, { color: ink }]}>{pun}</Text>
      <Text style={[styles.action, { color: ink }]}>{action}</Text>
    </Press>
  );
}

const INK = { pill: colors.accent, primary: colors.bg, ghost: colors.text } as const;

const styles = StyleSheet.create({
  /** Fills its cell, so that two buttons side by side are equally tall. */
  grow: { flexGrow: 1 },
  pun: { ...type.button, lineHeight: type.pun.lineHeight, textAlign: 'center' },
  smallPun: { ...type.pun, textAlign: 'center' },
  action: { ...type.action, textAlign: 'center' },
});

const wide = {
  minHeight: 52,
  paddingHorizontal: 18,
  paddingVertical: 12,
  borderRadius: radii.button,
};

const faces = StyleSheet.create({
  pill: { padding: 6, borderWidth: 2, borderColor: colors.accent, borderRadius: radii.pill },
  primary: { ...wide, backgroundColor: colors.accent },
  // The border takes room here, unlike the prototype's inset shadow, so the padding gives it up.
  ghost: {
    ...wide,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderWidth: 2,
    borderColor: colors.control,
  },
});
