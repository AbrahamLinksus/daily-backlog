/** One task: tick, title with its second line, and optionally buttons under it. */
import { Children, useEffect, type ReactNode } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';

import { taskMetaText } from '../../domain/text';
import { useLiveReducedMotion } from '../hooks/useLiveReducedMotion';
import { durations, timing } from '../theme/motion';
import { colors, LARGE_TEXT, radii, rowTextShadow, type } from '../theme/tokens';
import { Press } from './Press';
import { Tick } from './Tick';
import { TitleText } from './TitleText';

const SLIDE = 16;

export interface MetaPart {
  text: string;
  /** Due soon or overdue. */
  hot?: boolean;
}

interface Props {
  title: string;
  meta?: MetaPart[];
  done: boolean;
  onToggle: () => void | Promise<unknown>;
  /** Without it the title is not a button. */
  onOpen?: () => void;
  busy?: boolean;
  disabled?: boolean;
  first?: boolean;
  /** A task just added slides in from the left. */
  fresh?: boolean;
  /** On Today the character stands behind the row, and below large text its right fifth is free. */
  overCharacter?: boolean;
  testID?: string;
  /** The pun buttons, two to a line where they fit. */
  children?: ReactNode;
}

function useSlideIn(fresh: boolean) {
  const reduced = useLiveReducedMotion();
  const shown = useSharedValue(fresh && !reduced ? 0 : 1);
  useEffect(() => {
    shown.value = reduced ? 1 : timing(1, durations.enter);
  }, [reduced, shown]);
  return useAnimatedStyle(() => ({
    opacity: shown.value,
    transform: [{ translateX: (shown.value - 1) * SLIDE }],
  }));
}

/**
 * Over the character every word is white. What is due soon stays orange there too, on a solid card
 * fill of its own, so that it reads over any picture.
 */
function Meta({ parts, over }: { parts: MetaPart[]; over: boolean }) {
  const line = over ? parts.filter((part) => !part.hot) : parts;
  const pills = over ? parts.filter((part) => part.hot) : [];
  return (
    <>
      {line.length ? (
        <Text style={[styles.meta, over && [styles.shadow, styles.bright]]}>
          {line.map((part, index) => (
            <Text key={part.text} style={part.hot && styles.hot}>
              {index > 0 ? taskMetaText.separator : ''}
              {part.text}
            </Text>
          ))}
        </Text>
      ) : null}
      {pills.map((part) => (
        <View key={part.text} style={styles.pill} testID="due-pill">
          <Text style={[styles.meta, styles.hot]}>{part.text}</Text>
        </View>
      ))}
    </>
  );
}

function Name({ title, meta = [], done, onOpen, overCharacter = false }: Props) {
  const label = [title, ...meta.map((part) => part.text)].join(', ');
  const words = (
    <>
      <TitleText
        title={title}
        done={done}
        bright={overCharacter}
        style={overCharacter && styles.shadow}
      />
      {meta.length ? <Meta parts={meta} over={overCharacter} /> : null}
    </>
  );
  // With large text the words need the whole row, or long ones would break (decision A, T-80).
  const fifth = useWindowDimensions().fontScale < LARGE_TEXT && overCharacter;
  const face = [styles.name, fifth && styles.flushEnd];
  // The wrapper's parent is the row, so that the clear fifth is a fifth of the row.
  return (
    <View style={[styles.fill, fifth && styles.clear]}>
      {onOpen ? (
        // The rows touch each other, and the face is 48 high by itself.
        <Press flush label={label} onPress={onOpen} style={styles.grow} face={face}>
          {words}
        </Press>
      ) : (
        <View accessible accessibilityLabel={label} style={face}>
          {words}
        </View>
      )}
    </View>
  );
}

function Buttons({ children }: { children: ReactNode }) {
  // Two to a line on a narrow phone too, as in the prototype; only large text stacks them.
  const stacked = useWindowDimensions().fontScale >= LARGE_TEXT;
  return (
    <View style={styles.grid}>
      {Children.map(children, (child) => (
        <View style={[styles.cell, stacked && styles.whole]}>{child}</View>
      ))}
    </View>
  );
}

export function TaskRow(props: Props) {
  const { title, done, onToggle, busy = false, disabled = false, children, testID } = props;
  const slide = useSlideIn(props.fresh ?? false);
  return (
    <Animated.View
      style={[!props.first && styles.divided, !!children && styles.withButtons, slide]}
      testID={testID}
    >
      <View style={styles.row}>
        <View style={styles.tick}>
          <Tick
            checked={done}
            title={title}
            onPress={onToggle}
            busy={busy}
            disabled={disabled}
            {...(testID ? { testID: `${testID}-tick` } : {})}
          />
        </View>
        <Name {...props} />
      </View>
      {children ? <Buttons>{children}</Buttons> : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  divided: { borderTopWidth: 1, borderTopColor: colors.line },
  withButtons: { paddingTop: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 58 },
  tick: { marginStart: -11 },
  fill: { flex: 1 },
  grow: { flexGrow: 1 },
  name: {
    alignItems: 'stretch',
    justifyContent: 'center',
    minHeight: 48,
    paddingVertical: 8,
    paddingHorizontal: 6,
    borderRadius: radii.row,
  },
  clear: { paddingEnd: '20%' },
  flushEnd: { paddingEnd: 0 },
  meta: { ...type.small, color: colors.muted },
  hot: { color: colors.accent },
  bright: { color: colors.text },
  shadow: rowTextShadow,
  pill: {
    alignSelf: 'flex-start',
    marginTop: 2,
    // Its words start where the title's do. No further out than the name's padding, which clips.
    marginStart: -6,
    paddingStart: 6,
    paddingEnd: 8,
    paddingVertical: 1,
    borderRadius: radii.pill,
    backgroundColor: colors.card,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -4, paddingBottom: 10 },
  cell: { width: '50%', padding: 4 },
  whole: { width: '100%' },
});
