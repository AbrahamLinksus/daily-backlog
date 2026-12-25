import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View, type LayoutChangeEvent } from 'react-native';
import Animated from 'react-native-reanimated';

import type { CrewName } from '../../domain/character';
import { CREW_ART } from '../crew/art';
import { CrewPicture } from '../crew/CrewPicture';
import { HeaderBlock, type HeaderLink } from './HeaderBlock';
import type { SampleRow } from './sample';
import { SmallHeader } from './SmallHeader';
import { TaskCard } from './TaskCard';
import { CARD_BOTTOM_GAP, cardMinHeight, glowSize, heroBox, sideGap } from './scrollEffect';
import { useScene } from './useScene';
import { useScrollScene } from './useScrollScene';

interface Props {
  crew: CrewName;
  rows: SampleRow[];
  line: string;
  count: string;
  links: HeaderLink[];
  safeTop: number;
  wide: boolean;
}

/** LLD §9.6, back to front: character, scroll view (header block, card), small header. */
export function TodayPanel({ crew, rows, line, count, links, safeTop, wide }: Props) {
  const window = useWindowDimensions();
  const [area, setArea] = useState({ width: 0, height: 0 });
  const [helloH, setHelloH] = useState(0);
  const { width: nw, height: nh } = CREW_ART[crew];
  const measured = { area, helloH, safeTop, windowHeight: window.height, wide };
  const scene = useScene(measured, { nw, nh });
  const glow = scene ? glowSize(scene, window) : { width: 0, height: 0 };
  // Every character shown here is one of The Crew, so it leans.
  const scroll = useScrollScene(scene, glow, true);
  const side = area.width ? sideGap(area.width, wide) : 0;

  const measureArea = ({ nativeEvent: { layout } }: LayoutChangeEvent) =>
    setArea({ width: layout.width, height: layout.height });

  return (
    <View onLayout={measureArea} style={styles.fill} testID="today-panel">
      {scene ? (
        <Animated.View
          pointerEvents="none"
          style={[styles.character, { width: scene.w, height: scene.h }, scroll.styles.character]}
          testID="character"
        >
          <CrewPicture name={crew} width={scene.w} motion={scroll.crew} />
        </Animated.View>
      ) : null}
      <Animated.ScrollView
        contentContainerStyle={styles.content}
        onScroll={scroll.onScroll}
        // Android's stretch would pull the card away from the character behind it.
        overScrollMode="never"
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        testID="today-scroll"
      >
        <HeaderBlock
          line={line}
          count={count}
          links={links}
          safeTop={safeTop}
          heroHeight={heroBox(area.width, window.height).height}
          tappable={scroll.headerTaps}
          styles={scroll.styles}
          onLayout={(event) => setHelloH(event.nativeEvent.layout.height)}
        />
        <TaskCard
          rows={rows}
          side={side}
          minHeight={area.height ? cardMinHeight(area.height, safeTop) : 0}
          scene={scene}
          glow={glow}
          seeThrough={!scroll.reduced}
          styles={scroll.styles}
        />
      </Animated.ScrollView>
      <SmallHeader
        line={line}
        count={count}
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
  character: { position: 'absolute', left: 0, top: 0 },
  content: { paddingBottom: CARD_BOTTOM_GAP },
});
