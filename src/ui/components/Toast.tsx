/** A short message above the tab bar, or at the top over a sheet, announced to screen readers. */
import { useEffect, useRef } from 'react';
import { AccessibilityInfo, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';

import { useLiveReducedMotion } from '../hooks/useLiveReducedMotion';
import { durations, timing } from '../theme/motion';
import { colors, radii, type } from '../theme/tokens';

export const TOAST_MS = 2600;
/** The prototype's room between the toast and its tab bar. */
const GAP = 21;
const SLIDE = 20;
export const TOAST_TOP_GAP = 8;
export const TOAST_SIZE = { width: '92%', maxWidth: 440 } as const;

interface Props {
  /** Null shows nothing. */
  message: string | null;
  /** A new number shows the toast again, even with the same words. */
  id: number;
  /** Height of what the toast must stay clear of: the tab bar with its safe area. */
  above: number;
  /** Over a sheet, whose last button is at the bottom: `above` is then the top safe area. */
  atTop?: boolean;
  onHide: () => void;
  duration?: number;
  /** True when this toast was already on screen elsewhere: no announcement and no slide. */
  again?: boolean;
  /** How high the message is drawn. */
  onHeight?: (height: number) => void;
}

type ShownProps = Omit<Props, 'message' | 'id'> & { message: string };

/** Hides after its time, or longer if the phone asks for more time to read. */
function useTimeout(onHide: () => void, duration: number) {
  const hide = useRef(onHide);
  useEffect(() => {
    hide.current = onHide;
  });
  useEffect(() => {
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    void AccessibilityInfo.getRecommendedTimeoutMillis(duration)
      .catch(() => duration)
      .then((wait) => {
        if (live) timer = setTimeout(() => hide.current(), wait);
      });
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [duration]);
}

function useSlideUp(still: boolean) {
  const reduced = useLiveReducedMotion() || still;
  const shown = useSharedValue(reduced ? 1 : 0);
  useEffect(() => {
    shown.value = reduced ? 1 : timing(1, durations.toast);
  }, [reduced, shown]);
  return useAnimatedStyle(() => ({
    opacity: shown.value,
    transform: [{ translateY: (1 - shown.value) * SLIDE }],
  }));
}

function Shown(props: ShownProps) {
  const { message, above, atTop = false, onHide, duration = TOAST_MS, again = false } = props;
  const { onHeight } = props;
  const slide = useSlideUp(again);
  useTimeout(onHide, duration);
  useEffect(() => {
    if (!again) AccessibilityInfo.announceForAccessibility(message);
  }, [message, again]);
  return (
    <View
      // At the top it can lie over the sheet's Close, which keeps working.
      pointerEvents={atTop ? 'none' : 'box-none'}
      style={[styles.place, atTop ? { top: above + TOAST_TOP_GAP } : { bottom: above + GAP }]}
      testID="toast"
    >
      <Animated.View
        onLayout={(event) => onHeight?.(event.nativeEvent.layout.height)}
        style={[styles.box, slide]}
        testID="toast-box"
      >
        <Text style={styles.message}>{message}</Text>
      </Animated.View>
    </View>
  );
}

export function Toast({ message, id, ...rest }: Props) {
  return message === null ? null : <Shown key={id} message={message} {...rest} />;
}

const styles = StyleSheet.create({
  place: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  box: {
    ...TOAST_SIZE,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderWidth: 1,
    borderColor: colors.edge,
    borderRadius: radii.toast,
    backgroundColor: colors.toast,
  },
  message: { ...type.message, color: colors.text },
});
