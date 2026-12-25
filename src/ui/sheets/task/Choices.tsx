/** Done or not done, and Back to backlog for a task with a day: side by side where they fit. */
import { StyleSheet, View } from 'react-native';

import { labelsFor } from '../../../domain/labels';
import type { Task } from '../../../domain/task';
import { spokenAction, taskText } from '../../../domain/text';
import { Button } from '../../components/Button';
import { PunButton } from '../../components/PunButton';
import { useStacked } from './useStacked';

interface Props {
  task: Task;
  disabled: boolean;
  busy: boolean;
  onToggleDone: () => Promise<void>;
  onBacklog: () => Promise<void>;
}

/** A done task, or one with plain labels, gets no pun. */
function DoneButton({ task, disabled, busy, onToggleDone }: Omit<Props, 'onBacklog'>) {
  const label = task.done ? taskText.markNotDone : taskText.markDone;
  const press = { busy, disabled, onPress: onToggleDone, testID: 'task-done' };
  if (task.done || task.plainLabels) {
    return <Button {...press} label={label} outline spoken={spokenAction(label, task.title)} />;
  }
  const pun = labelsFor(task).done;
  return <PunButton {...press} action={label} look="ghost" pun={pun} title={task.title} />;
}

export function Choices({ onBacklog, ...done }: Props) {
  const stacked = useStacked();
  const cell = !stacked && styles.half;
  return (
    <View style={stacked ? styles.column : styles.row} testID="task-choices">
      <View style={cell}>
        <DoneButton {...done} />
      </View>
      {done.task.day === null ? (
        // Keeps the other button at half the width.
        !stacked && <View style={cell} />
      ) : (
        <View style={cell}>
          <Button
            busy={done.busy}
            disabled={done.disabled}
            label={taskText.toBacklog}
            onPress={onBacklog}
            outline
            spoken={spokenAction(taskText.toBacklog, done.task.title)}
            testID="task-backlog"
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 10 },
  column: { gap: 10 },
  half: { flex: 1 },
});
