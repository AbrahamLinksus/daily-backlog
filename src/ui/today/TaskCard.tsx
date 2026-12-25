import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { colors, radii, shadows } from '../theme/tokens';
import { CARD_BORDER, ovalRadii, type Scene } from './scrollEffect';
import type { SampleRow } from './sample';
import { TaskRow } from './TaskRow';
import type { ScrollStyles } from './useScrollScene';

interface Props {
  rows: SampleRow[];
  side: number;
  minHeight: number;
  /** Null until measured, and then the card is simply solid. */
  scene: Scene | null;
  glow: { width: number; height: number };
  /** False with reduced motion: no oval at all. */
  seeThrough: boolean;
  styles: Pick<ScrollStyles, 'oval' | 'solid'>;
}

const gradient = (scene: Scene) => {
  const { rx, ry } = ovalRadii(scene);
  return `radial-gradient(ellipse ${rx}px ${ry}px at 50% 50%, ${colors.cardSeeThrough} 68%, ${colors.card} 100%)`;
};

/**
 * The raised list. Its background is two layers that are never repainted: a fixed picture of the
 * oval, which moves, and the solid colour above it, which fades.
 */
export function TaskCard(props: Props) {
  const { rows, side, minHeight, scene, glow, seeThrough } = props;
  return (
    <View style={[styles.card, { marginHorizontal: side, minHeight }]} testID="task-card">
      {scene && seeThrough ? (
        <Animated.View
          pointerEvents="none"
          style={[styles.oval, glow, { backgroundImage: gradient(scene) }, props.styles.oval]}
          testID="see-through"
        />
      ) : null}
      <Animated.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, styles.solid, scene && props.styles.solid]}
        testID="card-solid"
      />
      {rows.map((row, index) => (
        <TaskRow key={row.id} row={row} first={index === 0} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    overflow: 'hidden',
    borderRadius: radii.card,
    borderWidth: CARD_BORDER,
    borderColor: colors.edge,
    boxShadow: shadows.card,
    paddingTop: 8,
    paddingHorizontal: 18,
    paddingBottom: 20,
  },
  oval: { position: 'absolute', left: 0, top: 0 },
  solid: { backgroundColor: colors.card },
});
