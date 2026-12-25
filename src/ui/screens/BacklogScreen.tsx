/** Tasks without a day, ranked, each with its four buttons (SPEC US-25, US-27). */
import { useCallback } from 'react';
import { FlatList, StyleSheet, type ListRenderItem } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Task } from '../../domain/task';
import { useLayout } from '../hooks/useLayout';
import { useNow } from '../hooks/useNow';
import { useSetting } from '../hooks/useSetting';
import { BacklogHeader } from './backlog/BacklogHeader';
import { BacklogRow } from './backlog/BacklogRow';
import { EmptyBacklog } from './backlog/EmptyBacklog';
import { rowWords } from './backlog/rowWords';
import { useBacklogList } from './backlog/useBacklogList';
import { useEnter } from './backlog/useEnter';
import { useRowActions } from './backlog/useRowActions';

const keyOf = (task: Task) => task.id;

export function BacklogScreen() {
  const { wide, gutter } = useLayout();
  const insets = useSafeAreaInsets();
  const now = useNow();
  const gaveUpOn = useSetting('gaveUpOn');
  // No time is shown until both are read, so that none is promised and then taken back.
  const remindersOn = (useSetting('remindersOn') ?? false) && gaveUpOn !== undefined;
  const { rows, leaving, fresh, count } = useBacklogList();
  const actions = useRowActions(rows, leaving);
  const entering = useEnter(wide);
  const lastIndex = rows.length - 1;

  const renderRow: ListRenderItem<Task> = useCallback(
    ({ item, index }) => (
      <BacklogRow
        {...rowWords(item, now, gaveUpOn ?? null, remindersOn)}
        actions={actions}
        done={leaving.has(item.id)}
        first={index === 0}
        fresh={fresh.has(item.id)}
        gutter={gutter}
        last={index === lastIndex}
      />
    ),
    [now, gaveUpOn, remindersOn, actions, leaving, fresh, gutter, lastIndex],
  );

  return (
    // Side by side, the shell already keeps the panels clear of the status bar.
    <Animated.View style={[styles.fill, { paddingTop: wide ? 0 : insets.top }, entering]}>
      <FlatList
        contentContainerStyle={styles.content}
        data={rows}
        initialNumToRender={8}
        keyExtractor={keyOf}
        ListEmptyComponent={<EmptyBacklog gutter={gutter} onAdd={actions.add} />}
        ListHeaderComponent={<BacklogHeader count={count} gutter={gutter} />}
        renderItem={renderRow}
        testID="backlog-list"
        windowSize={7}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { paddingBottom: 16 },
});
