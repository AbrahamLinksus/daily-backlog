/** A setting with its switch. */
import { StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import { durations } from '../theme/motion';
import { colors, radii, TOUCH_SLACK, TOUCH_TARGET, type } from '../theme/tokens';
import { Press } from './Press';
import { useProgress } from './useProgress';

const KNOB_TRAVEL = 20;

interface Props {
  title: string;
  note?: string;
  on: boolean;
  onChange: (on: boolean) => void | Promise<unknown>;
  disabled?: boolean;
  busy?: boolean;
  first?: boolean;
  testID?: string;
}

export function SwitchRow({ title, note, on, onChange, first, ...press }: Props) {
  const moved = useProgress(on, durations.switch);
  const knob = useAnimatedStyle(() => ({ transform: [{ translateX: moved.value * KNOB_TRAVEL }] }));
  const lit = useAnimatedStyle(() => ({ opacity: moved.value }));
  return (
    <View style={[styles.row, !first && styles.divided]}>
      {/* The switch says both, so a screen reader stops once. */}
      <View importantForAccessibility="no-hide-descendants" style={styles.words}>
        <Text style={styles.title}>{title}</Text>
        {note ? <Text style={styles.note}>{note}</Text> : null}
      </View>
      <Press
        {...press}
        onPress={() => onChange(!on)}
        role="switch"
        state={{ checked: on }}
        label={title}
        {...(note ? { hint: note } : {})}
        style={styles.target}
        face={styles.face}
      >
        <View style={styles.track}>
          <Animated.View style={[StyleSheet.absoluteFill, styles.lit, lit]} />
          <Animated.View style={[styles.knob, knob]} />
        </View>
      </Press>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingTop: 12 },
  divided: { borderTopWidth: 1, borderTopColor: colors.line },
  words: { flex: 1 },
  title: { ...type.body, color: colors.text },
  note: { ...type.small, color: colors.muted },
  target: { width: 56, height: TOUCH_TARGET + 2 * TOUCH_SLACK },
  face: { borderRadius: radii.pill },
  track: { width: 50, height: 30, borderRadius: 15, backgroundColor: colors.control },
  lit: { borderRadius: 15, backgroundColor: colors.accent },
  knob: {
    position: 'absolute',
    left: 4,
    top: 4,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.knob,
  },
});
