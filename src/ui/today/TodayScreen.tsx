/** Today, for now a trial of the scroll effect with sample rows and a stand-in (T-17). */
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useLayout } from '../hooks/useLayout';
import { colors, radii } from '../theme/tokens';
import { SAMPLE_ROWS, summaryOf, TRIAL_WORDS } from './sample';
import { STAND_INS, type ShapeName } from './standInArt';
import { PlusMark, TabBar } from './TabBar';
import { TodayPanel } from './TodayPanel';

const NEXT: Record<ShapeName, ShapeName> = { wide: 'square', square: 'tall', tall: 'wide' };

/** The two switches the phone check needs: the stand-in's shape, and one row or all. */
function useTrial() {
  const [shape, setShape] = useState<ShapeName>('wide');
  const [oneRow, setOneRow] = useState(false);
  const rows = oneRow ? SAMPLE_ROWS.slice(0, 1) : SAMPLE_ROWS;
  const links = [
    {
      testID: 'trial-shape',
      label: TRIAL_WORDS.shape[shape],
      onPress: () => setShape(NEXT[shape]),
    },
    {
      testID: 'trial-rows',
      label: oneRow ? TRIAL_WORDS.allRows : TRIAL_WORDS.oneRow,
      onPress: () => setOneRow(!oneRow),
    },
  ];
  return { art: STAND_INS[shape], rows, links, ...summaryOf(rows) };
}

export function TodayScreen() {
  const { wide, gutter } = useLayout();
  const insets = useSafeAreaInsets();
  const trial = useTrial();
  return (
    <View style={styles.fill} testID="today-screen">
      {/* Today stays first in the same tree, so a resize keeps its scroll position. */}
      <View
        style={[
          styles.fill,
          wide && [styles.columns, { marginTop: insets.top, marginBottom: insets.bottom }],
        ]}
      >
        <View style={[styles.fill, wide && [styles.panel, styles.todayPanel]]}>
          <TodayPanel {...trial} safeTop={wide ? 0 : insets.top} wide={wide} />
        </View>
        {wide ? (
          <>
            <View style={[styles.fill, styles.panel]} testID="backlog-space" />
            <View style={[styles.fill, styles.panel]} testID="week-space" />
          </>
        ) : null}
      </View>
      {wide ? (
        <View style={[styles.plus, { marginBottom: insets.bottom }]}>
          <PlusMark />
        </View>
      ) : (
        <TabBar side={gutter} safeBottom={insets.bottom} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  columns: {
    flexDirection: 'row',
    gap: 20,
    padding: 24,
    width: '100%',
    maxWidth: 1320,
    alignSelf: 'center',
  },
  panel: {
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.edge,
    borderRadius: radii.panel,
  },
  /** The character stands in the bottom right corner, so that corner is square. */
  todayPanel: { flex: 1.6, borderBottomRightRadius: 0 },
  plus: { position: 'absolute', right: 48, bottom: 40 },
});
