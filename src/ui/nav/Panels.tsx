/** The tab on screen; from 1200 wide all three side by side (prototype). */
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BacklogScreen } from '../screens/BacklogScreen';
import { WeekScreen } from '../screens/WeekScreen';
import { colors, radii } from '../theme/tokens';
import { TodayScreen } from '../today/TodayScreen';
import type { Tab } from './navReducer';

export function Panels({ tab, wide }: { tab: Tab; wide: boolean }) {
  const insets = useSafeAreaInsets();
  const columns = [styles.columns, { marginTop: insets.top, marginBottom: insets.bottom }];
  const panel = wide && styles.panel;
  return (
    // Today stays first in the same tree, so a resize keeps its scroll position. These views gain and
    // lose their looks on a resize; kept, so that Android does not drop and remake them (see TabBar).
    <View collapsable={false} style={[styles.fill, wide && columns]} testID="panels">
      {wide || tab === 'today' ? (
        <View
          collapsable={false}
          style={[styles.fill, panel, wide && styles.todayPanel]}
          testID="panel-today"
        >
          <TodayScreen />
        </View>
      ) : null}
      {wide || tab === 'backlog' ? (
        <View collapsable={false} style={[styles.fill, panel]} testID="panel-backlog">
          <BacklogScreen />
        </View>
      ) : null}
      {wide || tab === 'week' ? (
        <View collapsable={false} style={[styles.fill, panel]} testID="panel-week">
          <WeekScreen />
        </View>
      ) : null}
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
});
