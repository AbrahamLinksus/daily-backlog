/** The task's day and reminder, and the way to change them: Pick a day (prototype). */
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import type { Task } from '../../../domain/task';
import { clockText, commonText, longDate, spokenAction, taskText } from '../../../domain/text';
import { Button } from '../../components/Button';
import { colors, LARGE_TEXT, type } from '../../theme/tokens';

interface Props {
  task: Task;
  busy: boolean;
  onChange: () => void;
}

export function DayRow({ task, busy, onChange }: Props) {
  const large = useWindowDimensions().fontScale >= LARGE_TEXT;
  const action = task.day === null ? commonText.pickDay : taskText.changeDay;
  return (
    <View style={[styles.row, large ? styles.stacked : styles.beside]}>
      <View style={!large && styles.words}>
        <Text style={styles.day}>{task.day === null ? taskText.noDay : longDate(task.day)}</Text>
        <Text style={styles.time}>
          {task.time === null ? commonText.noReminder : clockText(task.time)}
        </Text>
      </View>
      <Button
        busy={busy}
        label={action}
        onPress={onChange}
        outline
        spoken={spokenAction(action, task.title)}
        testID="task-day"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { gap: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.line },
  beside: { flexDirection: 'row', alignItems: 'center' },
  stacked: { flexDirection: 'column' },
  words: { flex: 1 },
  day: { ...type.body, color: colors.text },
  time: { ...type.small, color: colors.muted },
});
