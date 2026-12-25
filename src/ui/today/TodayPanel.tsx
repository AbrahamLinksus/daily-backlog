import { useState, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View, type LayoutChangeEvent } from 'react-native';
import Animated from 'react-native-reanimated';

import type { Art } from '../../domain/packs';
import { CREW_ART } from '../crew/art';
import { CharacterLayer } from './CharacterLayer';
import { HeaderBlock, type HeaderWords } from './HeaderBlock';
import { SmallHeader } from './SmallHeader';
import { TaskCard } from './TaskCard';
import { CARD_BOTTOM_GAP, cardMinHeight, glowSize, heroBox, sideGap } from './scrollEffect';
import { usePlaying } from './usePlaying';
import { useScene } from './useScene';
import { useScrollScene } from './useScrollScene';

interface Props {
  /** Null until the chosen pack is read. */
  art: Art | null;
  onPictureFail: (uri: string) => void;
  header: HeaderWords;
  /** The count of the small header, which says the header's line again. */
  count: string;
  safeTop: number;
  wide: boolean;
  /** What stands in the card. */
  children: ReactNode;
}

function pictureSize(art: Art | null) {
  if (!art) return { nw: 0, nh: 0 };
  const { width, height } = art.kind === 'crew' ? CREW_ART[art.name] : art;
  return { nw: width, nh: height };
}

/** LLD §9.6, back to front: character, scroll view (header block, card), small header. */
export function TodayPanel({ art, header, safeTop, wide, ...props }: Props) {
  const window = useWindowDimensions();
  const [area, setArea] = useState({ width: 0, height: 0 });
  const [helloH, setHelloH] = useState(0);
  const measured = { area, helloH, safeTop, windowHeight: window.height, wide };
  const scene = useScene(measured, pictureSize(art));
  const glow = scene ? glowSize(scene, window) : { width: 0, height: 0 };
  // Only The Crew leans.
  const scroll = useScrollScene(scene, glow, art?.kind === 'crew');
  const { playing, scrollEvents } = usePlaying(art, scroll.reduced);
  const side = area.width ? sideGap(area.width, wide) : 0;

  const measureArea = ({ nativeEvent: { layout } }: LayoutChangeEvent) =>
    setArea({ width: layout.width, height: layout.height });

  return (
    <View onLayout={measureArea} style={styles.fill} testID="today-panel">
      {scene && art ? (
        <CharacterLayer
          art={art}
          motion={scroll.crew}
          onFail={props.onPictureFail}
          playing={playing}
          scene={scene}
          style={scroll.styles.character}
        />
      ) : null}
      <Animated.ScrollView
        {...scrollEvents}
        contentContainerStyle={styles.content}
        onScroll={scroll.onScroll}
        // Android's stretch would pull the card away from the character behind it.
        overScrollMode="never"
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        testID="today-scroll"
      >
        <HeaderBlock
          {...header}
          safeTop={safeTop}
          heroHeight={heroBox(area.width, window.height).height}
          tappable={scroll.headerTaps}
          styles={scroll.styles}
          onLayout={(event) => setHelloH(event.nativeEvent.layout.height)}
        />
        <TaskCard
          side={side}
          minHeight={area.height ? cardMinHeight(area.height, safeTop) : 0}
          scene={scene}
          glow={glow}
          seeThrough={!scroll.reduced}
          styles={scroll.styles}
        >
          {props.children}
        </TaskCard>
      </Animated.ScrollView>
      <SmallHeader
        line={header.line}
        count={props.count}
        safeTop={safeTop}
        side={side}
        style={scroll.styles.small}
        spoken={!scroll.headerTaps}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { paddingBottom: CARD_BOTTOM_GAP },
});
