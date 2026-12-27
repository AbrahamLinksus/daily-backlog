/** The tick circle: a checkbox that pops, draws its mark and gives a light buzz. */
import { useEffect, useRef } from 'react';
import { StyleSheet, Vibration, View } from 'react-native';
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  type SharedValue,
} from 'react-native-reanimated';

import { useLiveReducedMotion } from '../hooks/useLiveReducedMotion';
import { durations, timing } from '../theme/motion';
import { colors, TOUCH_SLACK, TOUCH_TARGET } from '../theme/tokens';
import { Press } from './Press';
import { IGNORED } from './useOnce';
import { useProgress } from './useProgress';

const BUZZ_MS = 12;
const POP_SCALE = 1.3;
const POP_UP = 0.4;

interface Props {
  checked: boolean;
  /** The task's title, which names the checkbox. */
  title: string;
  onPress: () => void | Promise<unknown>;
  testID?: string;
  disabled?: boolean;
  busy?: boolean;
}

/** Pops only when a task becomes done in front of the owner, never on first draw. */
function usePop(checked: boolean) {
  const reduced = useLiveReducedMotion();
  const scale = useSharedValue(1);
  const was = useRef(checked);
  useEffect(() => {
    const ticked = checked && !was.current;
    was.current = checked;
    if (!ticked || reduced) return;
    scale.value = withSequence(
      ReduceMotion.Never,
      timing(POP_SCALE, durations.pop * POP_UP),
      timing(1, durations.pop * (1 - POP_UP)),
    );
  }, [checked, reduced, scale]);
  return useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
}

interface Line {
  left: number;
  top: number;
  width: number;
  angle: string;
  /** The part of the drawing time this stroke takes. */
  from: number;
  to: number;
}

/** One of the mark's two strokes, grown from its start. */
function Stroke({ drawn, line }: { drawn: SharedValue<number>; line: Line }) {
  const { left, top, width, angle, from, to } = line;
  const growing = useAnimatedStyle(() => {
    const share = Math.max(0, Math.min((drawn.value - from) / (to - from), 1));
    return { opacity: share > 0 ? 1 : 0, transform: [{ rotate: angle }, { scaleX: share }] };
  });
  return <Animated.View style={[styles.stroke, { left, top, width }, growing]} />;
}

export function Tick({ checked, title, onPress, ...press }: Props) {
  const drawn = useProgress(checked, durations.draw);
  const popped = usePop(checked);
  // No buzz for a tap that does nothing.
  const tap = () => {
    const result = onPress();
    if (result !== IGNORED) Vibration.vibrate(BUZZ_MS);
    return result;
  };
  return (
    <Press
      {...press}
      onPress={tap}
      role="checkbox"
      state={{ checked }}
      label={title}
      style={styles.area}
      face={styles.round}
    >
      <Animated.View style={[styles.circle, checked && styles.filled, popped]}>
        <View style={styles.mark}>
          <Stroke drawn={drawn} line={SHORT} />
          <Stroke drawn={drawn} line={LONG} />
        </View>
      </Animated.View>
    </Press>
  );
}

/**
 * The prototype's path M5 13 l5 5 9 -12, at two thirds: each stroke turns about its start, and is
 * half its thickness longer at both ends, as a round cap is.
 */
const SHORT: Line = { left: 2.4, top: 6.35, width: 7.4, angle: '45deg', from: 0, to: 0.33 };
const LONG: Line = { left: 5.9, top: 11.7, width: 12.7, angle: '-53deg', from: 0.33, to: 1 };

const styles = StyleSheet.create({
  area: { width: TOUCH_TARGET, height: TOUCH_TARGET + 2 * TOUCH_SLACK },
  round: { borderRadius: 24 },
  circle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 3,
    borderColor: colors.muted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filled: { backgroundColor: colors.accent, borderColor: colors.accent },
  mark: { width: 16, height: 16 },
  stroke: {
    position: 'absolute',
    height: 2.7,
    borderRadius: 1.35,
    backgroundColor: colors.bg,
    transformOrigin: 'left center',
  },
});
