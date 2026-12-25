import { Image } from 'expo-image';
import { StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

import type { CrewName } from '../../domain/character';
import { characterText } from '../../domain/text';
import { CREW_ART, type Eye } from './art';
import { eyeTransform } from './motion';

export interface CrewMotion {
  /** Degrees, positive to the right. */
  lean: SharedValue<number>;
  /** How far the eyes look toward the tasks, 0 to 1. */
  look: SharedValue<number>;
  /** 0 is open, 1 is shut. */
  closed: SharedValue<number>;
  reduced: boolean;
}

interface Props {
  name: CrewName;
  width: number;
  motion: CrewMotion;
}

/**
 * One of The Crew, `width` wide: the back picture, the eyes as round views, the front picture. To a
 * screen reader it is one image.
 */
export function CrewPicture({ name, width, motion }: Props) {
  const art = CREW_ART[name];
  const unit = width / art.width;
  const leaning = useAnimatedStyle(() => ({
    transform: [{ rotate: `${motion.reduced ? 0 : motion.lean.value}deg` }],
  }));
  return (
    <Animated.View
      accessible
      accessibilityLabel={characterText.crewName}
      accessibilityRole="image"
      style={[styles.feet, { width, height: art.height * unit }, leaning]}
      testID={`crew-${name}`}
    >
      <Image
        contentFit="contain"
        source={art.back}
        style={StyleSheet.absoluteFill}
        testID="crew-back"
      />
      {art.eyes.map((eye, index) => (
        <CrewEye key={`${name}-${index}`} eye={eye} unit={unit} motion={motion} />
      ))}
      <Image
        contentFit="contain"
        source={art.front}
        style={StyleSheet.absoluteFill}
        testID="crew-front"
      />
    </Animated.View>
  );
}

function CrewEye({ eye, unit, motion }: { eye: Eye; unit: number; motion: CrewMotion }) {
  const moving = useAnimatedStyle(() => ({
    transform: eyeTransform(
      eye.travel,
      motion.reduced ? 0 : motion.look.value,
      motion.reduced ? 0 : motion.closed.value,
      unit,
    ),
  }));
  const size = 2 * eye.r * unit;
  return (
    <Animated.View
      style={[
        styles.eye,
        {
          left: (eye.cx - eye.r) * unit,
          top: (eye.cy - eye.r) * unit,
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: eye.fill,
        },
        moving,
      ]}
      testID={eye.pupil ? 'crew-pupil' : 'crew-white'}
    />
  );
}

const styles = StyleSheet.create({
  /** It leans around the middle of its bottom edge. */
  feet: { transformOrigin: '50% 100%' },
  eye: { position: 'absolute' },
});
