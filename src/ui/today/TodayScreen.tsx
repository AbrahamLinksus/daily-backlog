/** Today (SPEC US-05, US-12, US-13): the character, the day's line and its tasks. */
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Day } from '../../domain/dates';
import type { CharacterView } from '../../domain/task';
import { todayText } from '../../domain/text';
import { useEmptyQuestionPointer } from '../hooks/useEmptyQuestion';
import { useLayout } from '../hooks/useLayout';
import type { HeaderWords } from './HeaderBlock';
import { TodayContent } from './TodayContent';
import { TodayList } from './TodayList';
import { TodayPanel } from './TodayPanel';
import { useCharacterArt } from './useCharacterArt';
import { useToday, useTodayActions } from './useToday';

/** The count and "Call it a day", or what can wait and the way back. */
function headerWords(
  view: CharacterView,
  day: Day,
  actions: ReturnType<typeof useTodayActions>,
): HeaderWords {
  const { state, line, done, total } = view;
  const open = total - done;
  const base = { line, onSettings: actions.settings };
  if (state === 'given_up') {
    const link = { testID: 'keep-going', label: todayText.keepGoing, onPress: actions.keepGoing };
    return { ...base, status: todayText.canWait(open), link };
  }
  const link = {
    testID: 'call-it-a-day',
    label: todayText.callItADay,
    onPress: actions.callItADay,
  };
  return { ...base, status: todayText.dayDoneCount(day, done, total), link: open ? link : null };
}

/** The tab bar and the wide layout are the shell's. */
export function TodayScreen() {
  const { wide } = useLayout();
  const insets = useSafeAreaInsets();
  const { now, rows, view, earlier, read, packId } = useToday();
  // On wide windows the backlog, with the question itself, stands beside Today.
  const asked = useEmptyQuestionPointer(!wide);
  const actions = useTodayActions(rows, view, { earlier, asked });
  const { art, onFail } = useCharacterArt(packId, view.state);
  return (
    <View style={styles.fill} testID="today-screen">
      <TodayPanel
        art={art}
        onPictureFail={onFail}
        header={{ ...headerWords(view, now.day, actions), unread: !read }}
        count={todayText.doneCount(view.done, view.total)}
        safeTop={wide ? 0 : insets.top}
        wide={wide}
      >
        <TodayContent
          earlier={earlier}
          list={<TodayList rows={rows} now={now} onToggle={actions.toggle} onOpen={actions.open} />}
          empty={rows.length === 0}
          onAnswerInBacklog={asked ? actions.backlog : undefined}
          onPickFromBacklog={wide ? undefined : actions.backlog}
          onReview={() => actions.review(now.day)}
        />
      </TodayPanel>
    </View>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
