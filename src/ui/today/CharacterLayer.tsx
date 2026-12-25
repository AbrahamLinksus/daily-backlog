import { StyleSheet } from 'react-native';
import Animated from 'react-native-reanimated';

import type { Art } from '../../domain/packs';
import type { CrewMotion } from '../crew/CrewPicture';
import { CharacterPicture } from './CharacterPicture';
import type { Scene } from './scrollEffect';
import type { ScrollStyles } from './useScrollScene';

interface Props {
  art: Art;
  scene: Scene;
  style: ScrollStyles['character'];
  motion: CrewMotion;
  playing: boolean;
  onFail: (uri: string) => void;
}

/** The character, fixed behind the scroll view and moved by it. */
export function CharacterLayer({ scene, style, ...picture }: Props) {
  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.character, { width: scene.w, height: scene.h }, style]}
      testID="character"
    >
      <CharacterPicture width={scene.w} height={scene.h} {...picture} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({ character: { position: 'absolute', left: 0, top: 0 } });
