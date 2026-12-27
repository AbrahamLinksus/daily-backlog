/** The chosen file: its date and count, what a restore would do, and Restore and Cancel. */
import { useEffect, useRef } from 'react';
import { AccessibilityInfo, StyleSheet, Text, View, type HostInstance } from 'react-native';

import { commonText } from '../../../domain/text';
import { restoreText } from '../../../domain/textBackup';
import { packText } from '../../../domain/textPacks';
import { IGNORED } from '../../components/useOnce';
import { useNav } from '../../nav/NavContext';
import { colors, type } from '../../theme/tokens';
import { Answers } from '../Question';
import type { RestoreState } from './state';
import { useStill } from './useRestore';

type Props = {
  state: Extract<RestoreState, { k: 'ask' | 'restoring' | 'done' }>;
  confirm: () => void;
};

/** Every title, however long: the sheet scrolls. */
function Removals({ state }: Pick<Props, 'state'>) {
  const titles = state.plan.remove;
  return (
    <View>
      <Text accessibilityRole="header" style={styles.words}>
        {restoreText.willRemove(titles.length)}
      </Text>
      <View accessibilityRole="list">
        {titles.map((task) => (
          <Text key={task.id} style={styles.title}>
            {task.title}
          </Text>
        ))}
      </View>
    </View>
  );
}

/** Under the list, where the owner's finger is. */
function Status({ state }: Pick<Props, 'state'>) {
  if (state.k === 'done') return <Text style={styles.words}>{restoreText.done}</Text>;
  if (state.k === 'ask') {
    return state.note === null ? null : (
      <Text style={[styles.words, state.failed && styles.bad]}>{state.note}</Text>
    );
  }
  return (
    <View>
      <Text style={styles.words}>{restoreText.restoring}</Text>
      {state.slow ? <Text style={styles.words}>{packText.slow}</Text> : null}
    </View>
  );
}

/**
 * Sends a screen reader to the date and count when the list arrives or changes, and with the
 * result: what it was on has gone. A failure leaves it on the button.
 */
function useSummaryFocus(state: Props['state']) {
  const summary = useRef<HostInstance>(null);
  const content = state.k === 'done' ? state.k : state.plan;
  useEffect(() => {
    if (summary.current) AccessibilityInfo.sendAccessibilityEvent(summary.current, 'focus');
  }, [content]);
  return summary;
}

export function Chosen({ state, confirm }: Props) {
  const nav = useNav();
  const still = useStill(state);
  const summary = useSummaryFocus(state);
  const { day, count } = state.opened;
  return (
    <>
      <Text accessible ref={summary} style={styles.summary}>
        {restoreText.fileSummary(day, count)}
      </Text>
      {/* After a restore these are no longer what "will" happen. */}
      {state.k === 'done' ? null : (
        <>
          <Text style={styles.words}>{restoreText.goesBack}</Text>
          <Removals state={state} />
        </>
      )}
      <Status state={state} />
      {state.k === 'done' ? null : (
        <Answers
          busy={state.k === 'restoring'}
          risky={{
            label: restoreText.confirm,
            testID: 'restore-confirm',
            onPress: () => (still() ? confirm() : IGNORED),
          }}
          safe={{ label: commonText.cancel, testID: 'restore-cancel', onPress: nav.close }}
          testID="restore-answers"
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  summary: { ...type.miniTitle, color: colors.text },
  words: { ...type.body, color: colors.text },
  bad: { color: colors.danger },
  title: {
    ...type.body,
    color: colors.text,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
});
