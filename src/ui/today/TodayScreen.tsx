/** Today, for now a trial of the scroll effect with sample rows and The Crew (T-17, T-20). */
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { CrewName } from '../../domain/character';
import { useLayout } from '../hooks/useLayout';
import { SAMPLE_ROWS, summaryOf, TRIAL_WORDS } from './sample';
import { TodayPanel } from './TodayPanel';

const NEXT: Record<CrewName, CrewName> = {
  nothing_done: 'started',
  started: 'over_halfway',
  over_halfway: 'nearly_there',
  nearly_there: 'all_done',
  all_done: 'given_up',
  given_up: 'nothing_done',
};

/** The two switches the phone check needs: which of The Crew, and one row or all. */
function useTrial() {
  const [crew, setCrew] = useState<CrewName>('nothing_done');
  const [oneRow, setOneRow] = useState(false);
  const rows = oneRow ? SAMPLE_ROWS.slice(0, 1) : SAMPLE_ROWS;
  const links = [
    {
      testID: 'trial-character',
      label: TRIAL_WORDS.character[crew],
      onPress: () => setCrew(NEXT[crew]),
    },
    {
      testID: 'trial-rows',
      label: oneRow ? TRIAL_WORDS.allRows : TRIAL_WORDS.oneRow,
      onPress: () => setOneRow(!oneRow),
    },
  ];
  return { crew, rows, links, ...summaryOf(rows) };
}

/** The tab bar and the wide layout are the shell's. */
export function TodayScreen() {
  const { wide } = useLayout();
  const insets = useSafeAreaInsets();
  const trial = useTrial();
  return (
    <View style={styles.fill} testID="today-screen">
      <TodayPanel {...trial} safeTop={wide ? 0 : insets.top} wide={wide} />
    </View>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
