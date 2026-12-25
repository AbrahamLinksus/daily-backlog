/** Today, Backlog, Week and the + button (prototype). */
import { StyleSheet, Text, useWindowDimensions, View, type LayoutChangeEvent } from 'react-native';

import { commonText } from '../../domain/text';
import { Press } from '../components/Press';
import { colors, type } from '../theme/tokens';
import type { Tab } from './navReducer';

const TABS: Tab[] = ['today', 'backlog', 'week'];

interface Props {
  tab: Tab;
  onTab: (tab: Tab) => void;
  onAdd: () => void;
  side: number;
  safeBottom: number;
  onLayout: (event: LayoutChangeEvent) => void;
}

/**
 * Two rows when large text leaves no room for one. The rows are laid out here: with `flexWrap`,
 * Android kept the bar one row high and drew the second one behind the system's navigation bar.
 */
function rowsFor(width: number, fontScale: number): Tab[][] {
  const oneRow = width >= 170 + 145 * fontScale;
  return oneRow ? [TABS] : [TABS.slice(0, 2), TABS.slice(2)];
}

export function TabBar({ tab, onTab, onAdd, side, safeBottom, onLayout }: Props) {
  const window = useWindowDimensions();
  const rows = rowsFor(window.width, window.fontScale);
  const inset = { paddingHorizontal: Math.max(16, side), paddingBottom: 12 + safeBottom };
  const button = (name: Tab) => (
    <Press
      key={name}
      face={styles.tab}
      label={commonText[name]}
      onPress={() => onTab(name)}
      role="tab"
      state={{ selected: name === tab }}
      testID={`tab-${name}`}
    >
      <Text style={[styles.text, name === tab && styles.on]}>{commonText[name]}</Text>
      {/*
        Without colour, Android would drop this view and make it anew when its tab is chosen. When
        the tab changes in the first frame, as with a link, React Native 0.88 then loses track of it
        and crashes at the next tap.
      */}
      <View collapsable={false} style={[styles.underline, name === tab && styles.underlineOn]} />
    </Press>
  );
  return (
    <View
      accessibilityRole="tablist"
      onLayout={onLayout}
      style={[styles.bar, inset]}
      testID="tab-bar"
    >
      {rows.map((names, index) => (
        <View key={names[0]} style={styles.row} testID="tab-row">
          {names.map(button)}
          {index === rows.length - 1 ? <AddButton onPress={onAdd} style={styles.last} /> : null}
        </View>
      ))}
    </View>
  );
}

export function AddButton({ onPress, style }: { onPress: () => void; style?: object }) {
  return (
    <Press
      face={styles.plus}
      label={commonText.addTask}
      onPress={onPress}
      ripple={colors.bg}
      style={style}
      testID="add-task"
    >
      <View style={styles.across} />
      <View style={styles.down} />
    </Press>
  );
}

const styles = StyleSheet.create({
  bar: {
    gap: 4,
    paddingTop: 8,
    backgroundColor: colors.card,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  tab: { minHeight: 48, paddingHorizontal: 10, gap: 4, borderRadius: 12 },
  text: { ...type.body, color: colors.muted },
  on: { color: colors.text },
  underline: { height: 3, alignSelf: 'stretch' },
  underlineOn: { backgroundColor: colors.accent },
  last: { marginStart: 'auto' },
  plus: { width: 54, height: 54, borderRadius: 27, backgroundColor: colors.accent },
  across: {
    position: 'absolute',
    width: 22,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.bg,
  },
  down: { position: 'absolute', width: 4, height: 22, borderRadius: 2, backgroundColor: colors.bg },
});
