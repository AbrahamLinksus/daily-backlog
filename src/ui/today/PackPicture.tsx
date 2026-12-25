import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { AppState, StyleSheet } from 'react-native';

import type { Art } from '../../domain/packs';

/** A file that has not loaded after this long on screen is given up for The Crew. */
export const LOAD_LIMIT_MS = 5000;

interface Props {
  art: Extract<Art, { kind: 'file' }>;
  width: number;
  height: number;
  /** An animated picture shows its first frame unless this is set. */
  playing: boolean;
  onFail: (uri: string) => void;
}

/** Runs only while the app is in front, and starts over on each return to it. */
function useLoadLimit(waiting: boolean, uri: string, art: string, onFail: Props['onFail']) {
  useEffect(() => {
    if (!waiting) return undefined;
    let limit: ReturnType<typeof setTimeout> | undefined;
    const stop = () => clearTimeout(limit);
    const start = () => {
      stop();
      limit = setTimeout(() => onFail(art), LOAD_LIMIT_MS);
    };
    start();
    const changed = AppState.addEventListener('change', (state) =>
      state === 'active' ? start() : stop(),
    );
    return () => {
      stop();
      changed.remove();
    };
    // `uri` is the file waited for: each one has the whole time.
  }, [waiting, uri, art, onFail]);
}

/**
 * A pack's file, which is never looked into. Give it the art's address as its key, so that what a
 * file answers late reaches no other picture.
 */
export function PackPicture({ art, width, height, playing, onFail }: Props) {
  const uri = art.animated && !playing ? art.stillUri : art.uri;
  const [loaded, setLoaded] = useState<ReadonlySet<string>>(new Set());
  const waiting = !loaded.has(uri);
  useLoadLimit(waiting, uri, art.uri, onFail);
  return (
    <Image
      accessible={false}
      // Kept decoded, as scrolling switches between the two files.
      cachePolicy="memory"
      contentFit="contain"
      onError={() => onFail(art.uri)}
      onLoad={() => setLoaded((before) => new Set([...before, uri]))}
      source={{ uri }}
      style={[{ width, height }, art.mirror && styles.mirrored]}
      testID="pack-picture"
    />
  );
}

const styles = StyleSheet.create({ mirrored: { transform: [{ scaleX: -1 }] } });
