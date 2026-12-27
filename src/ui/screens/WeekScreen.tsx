/** Today and six days with their tasks, then "Later" for those further ahead (SPEC US-06). */
import { useCallback, useMemo } from 'react';
import { FlatList, StyleSheet, type ListRenderItem } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Day } from '../../domain/dates';
import { DAY_LIMIT } from '../../domain/day';
import { commonText, weekText } from '../../domain/text';
import { useEnter } from '../hooks/useEnter';
import { useLayout } from '../hooks/useLayout';
import { useNow } from '../hooks/useNow';
import { useTasks } from '../hooks/useTasks';
import { DayHeading } from './week/DayHeading';
import { FreeDay } from './week/FreeDay';
import { rowWords } from './week/rowWords';
import { useOpenTask } from './week/useOpenTask';
import { weekItems, type WeekItem } from './week/weekItems';
import { WeekRow } from './week/WeekRow';
import { WeekTitle } from './week/WeekTitle';

const keyOf = (item: WeekItem) => item.key;

/** Room at the end of the list, so that on wide windows the + never stays over the last row. */
const UNDER_PLUS = 80;

function headingWords(item: Extract<WeekItem, { kind: 'day' | 'later' }>, today: Day) {
  if (item.kind === 'later') return { title: commonText.later, note: null, today: false };
  const { day, total } = item;
  return {
    title: weekText.dayTitle(day, today),
    note: weekText.dayNote(day, total, DAY_LIMIT),
    today: day === today,
  };
}

export function WeekScreen() {
  const { wide, gutter } = useLayout();
  const insets = useSafeAreaInsets();
  const now = useNow();
  const tasks = useTasks();
  const open = useOpenTask();
  const entering = useEnter(wide);
  const items = useMemo(() => weekItems(tasks, now.day), [tasks, now.day]);
  const lastIndex = items.length - 1;

  const renderItem: ListRenderItem<WeekItem> = useCallback(
    ({ item, index }) => {
      const last = index === lastIndex;
      if (item.kind === 'free') return <FreeDay gutter={gutter} last={last} />;
      if (item.kind === 'task') {
        return (
          <WeekRow
            {...rowWords(item.task, now, item.later)}
            endsDay={item.endsDay}
            gutter={gutter}
            last={last}
            onOpen={open}
          />
        );
      }
      return <DayHeading {...headingWords(item, now.day)} first={index === 0} gutter={gutter} />;
    },
    [now, open, gutter, lastIndex],
  );

  return (
    // Side by side, the shell already keeps the panels clear of the status bar.
    <Animated.View
      style={[styles.fill, { paddingTop: wide ? 0 : insets.top }, entering]}
      testID="week-screen"
    >
      <FlatList
        contentContainerStyle={wide ? styles.wideContent : styles.content}
        data={items}
        initialNumToRender={20}
        keyExtractor={keyOf}
        ListHeaderComponent={<WeekTitle gutter={gutter} />}
        renderItem={renderItem}
        testID="week-list"
        windowSize={7}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { paddingBottom: 16 },
  wideContent: { paddingBottom: UNDER_PLUS },
});
