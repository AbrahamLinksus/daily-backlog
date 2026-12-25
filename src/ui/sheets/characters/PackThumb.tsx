/** One of a pack's pictures, small and still. The file is never looked into or named. */
import { Image } from 'expo-image';
import { useCallback, useEffect, useState, type ComponentProps } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSharedValue } from 'react-native-reanimated';

import type { CharacterState } from '../../../domain/task';
import { CREW_ART } from '../../crew/art';
import { CrewPicture } from '../../crew/CrewPicture';
import { useServices } from '../../services';
import { startLimit } from './withLimit';

const WIDTH = 44;
const HEIGHT = 48;
/** A file that has not loaded by now is given up for The Crew. */
export const PICTURE_LIMIT_MS = 5000;

interface Props {
  packId: string;
  state: CharacterState;
  onFail: () => void;
}

/** The Crew's picture at rest. */
function StillCrew({ name }: { name: CharacterState }) {
  const motion: ComponentProps<typeof CrewPicture>['motion'] = {
    lean: useSharedValue(0),
    look: useSharedValue(0),
    closed: useSharedValue(0),
    reduced: true,
  };
  const art = CREW_ART[name];
  const width = Math.min(WIDTH, (HEIGHT * art.width) / art.height);
  return <CrewPicture name={name} width={width} motion={motion} />;
}

interface FileProps {
  uri: string;
  mirror: boolean;
  onFail: () => void;
}

function FilePicture({ uri, mirror, onFail }: FileProps) {
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    if (loaded) return undefined;
    return startLimit(PICTURE_LIMIT_MS, onFail);
  }, [loaded, onFail]);
  return (
    <Image
      accessible={false}
      cachePolicy="memory"
      contentFit="contain"
      contentPosition="bottom"
      onError={onFail}
      onLoad={() => setLoaded(true)}
      source={{ uri }}
      style={[styles.picture, mirror && styles.mirrored]}
      testID="pack-thumb"
    />
  );
}

export function PackThumb({ packId, state, onFail }: Props) {
  const art = useServices().characters.artFor(packId, state);
  const [failed, setFailed] = useState<string | null>(null);
  const uri = art.kind === 'file' ? art.stillUri : null;
  const giveUp = useCallback(() => {
    setFailed(uri);
    onFail();
  }, [uri, onFail]);
  return (
    <View style={styles.slot}>
      {art.kind === 'file' && failed !== uri ? (
        <FilePicture key={uri} uri={art.stillUri} mirror={art.mirror} onFail={giveUp} />
      ) : (
        <StillCrew name={state} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  slot: { width: WIDTH, height: HEIGHT, justifyContent: 'flex-end', alignItems: 'center' },
  picture: { width: WIDTH, height: HEIGHT },
  mirrored: { transform: [{ scaleX: -1 }] },
});
