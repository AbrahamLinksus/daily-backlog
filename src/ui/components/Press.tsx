/** The one button wrapper (LLD §9.7): shrinks, ripples from the finger and acts once. */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Pressable,
  StyleSheet,
  type AccessibilityRole,
  type AccessibilityState,
  type GestureResponderEvent,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';

import { useLiveReducedMotion } from '../hooks/useLiveReducedMotion';
import { durations, timing } from '../theme/motion';
import { colors, TOUCH_SLACK, TOUCH_TARGET } from '../theme/tokens';
import { Ripple, type RippleSpot } from './Ripple';
import { useOnce } from './useOnce';

const PRESSED_SCALE = 0.95;

export interface PressProps {
  /** A returned promise keeps the button busy until it settles. */
  onPress: () => void | Promise<unknown>;
  children: ReactNode;
  testID?: string;
  label?: string;
  hint?: string;
  role?: AccessibilityRole;
  state?: AccessibilityState;
  disabled?: boolean;
  busy?: boolean;
  /** For a button whose neighbour touches it: nothing is taken outside its own place. */
  flush?: boolean;
  /** Where the button sits: the area that takes the touch. */
  style?: StyleProp<ViewStyle>;
  /** How it looks: the part that shrinks. */
  face?: StyleProp<ViewStyle>;
  ripple?: string;
}

function useFeedback() {
  const reduced = useLiveReducedMotion();
  const scale = useSharedValue(1);
  const size = useRef(0);
  const count = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [spot, setSpot] = useState<RippleSpot | null>(null);
  useEffect(() => () => clearTimeout(timer.current), []);

  const to = (value: number) => {
    scale.value = reduced ? value : timing(value, durations.press);
  };
  const pressIn = ({ nativeEvent }: GestureResponderEvent) => {
    to(PRESSED_SCALE);
    if (reduced) return;
    count.current += 1;
    const { locationX: x, locationY: y } = nativeEvent;
    setSpot({ id: count.current, x, y, size: size.current * 2 });
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setSpot(null), durations.ripple);
  };
  const measure = ({ nativeEvent: { layout } }: LayoutChangeEvent) => {
    size.current = Math.max(layout.width, layout.height);
  };
  const shrunk = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return { spot, shrunk, pressIn, pressOut: () => to(1), measure };
}

/** Only `disabled` dims: waiting blocks taps without it, so a quick save does not flash. */
const faceStyle = (face: PressProps['face'], disabled: boolean, focused: boolean) => [
  styles.face,
  face,
  disabled && styles.off,
  focused && styles.focused,
];

const targetStyle = ({ flush, style }: PressProps) => [styles.target, flush && styles.flush, style];

export function Press(props: PressProps) {
  const { disabled = false, busy = false, role = 'button', ripple = colors.text } = props;
  const once = useOnce(props.onPress);
  const feedback = useFeedback();
  const waiting = busy || once.running;
  const [focused, setFocused] = useState(false);

  return (
    <Pressable
      accessibilityHint={props.hint}
      accessibilityLabel={props.label}
      accessibilityRole={role}
      accessibilityState={{ ...props.state, disabled: disabled || waiting, busy: waiting }}
      disabled={disabled || waiting}
      onBlur={() => setFocused(false)}
      onFocus={() => setFocused(true)}
      onPress={once.run}
      onPressIn={feedback.pressIn}
      onPressOut={feedback.pressOut}
      style={targetStyle(props)}
      testID={props.testID}
    >
      {/* Touches land on the Pressable, so their position is measured from its corner. */}
      <Animated.View
        onLayout={feedback.measure}
        pointerEvents="none"
        style={[faceStyle(props.face, disabled, focused), feedback.shrunk]}
        testID={props.testID && `${props.testID}-face`}
      >
        {props.children}
        {feedback.spot ? (
          <Ripple key={feedback.spot.id} spot={feedback.spot} color={ripple} />
        ) : null}
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  target: {
    minWidth: TOUCH_TARGET,
    minHeight: TOUCH_TARGET,
    paddingVertical: TOUCH_SLACK,
    marginVertical: -TOUCH_SLACK,
  },
  flush: { minHeight: TOUCH_TARGET - 2 * TOUCH_SLACK, paddingVertical: 0, marginVertical: 0 },
  face: { flexGrow: 1, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  off: { opacity: 0.4 },
  /** Shown for a keyboard or a switch control; a touch does not focus. */
  focused: { outlineWidth: 3, outlineStyle: 'solid', outlineColor: colors.text, outlineOffset: 2 },
});
