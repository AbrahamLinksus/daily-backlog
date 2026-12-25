/** One task: its words, deadline, day and done, and the way to delete it (prototype, US-15). */
import { StyleSheet, Text } from 'react-native';

import { TITLE_COUNTER_FROM, TITLE_MAX, type Task } from '../../domain/task';
import { scheduleText, taskText } from '../../domain/text';
import { Button } from '../components/Button';
import { DeadlineField } from '../components/DeadlineField';
import { Press } from '../components/Press';
import { TextField } from '../components/TextField';
import { useTasks } from '../hooks/useTasks';
import type { Sheet } from '../nav/navReducer';
import { colors, radii, type } from '../theme/tokens';
import { SheetFrame } from './SheetFrame';
import { Choices } from './task/Choices';
import { DayRow } from './task/DayRow';
import { NotesField } from './task/NotesField';
import { useTaskForm } from './task/useTaskForm';

function TaskForm({ task }: { task: Task }) {
  const form = useTaskForm(task);
  const { title, notes, deadline } = form.fields;
  return (
    <SheetFrame title={taskText.heading}>
      <TextField
        label={taskText.titleField}
        // Longer text from Notion is shown whole; the box does not cut it.
        maxLength={Math.max(TITLE_MAX, task.title.length, title.length)}
        onChangeText={(text) => form.change('title', text)}
        testID="task-title"
        value={title}
        {...(title.length >= TITLE_COUNTER_FROM
          ? { note: scheduleText.titleCounter(title.length, TITLE_MAX) }
          : {})}
      />
      <NotesField
        onChange={(text) => form.change('notes', text)}
        task={task}
        tooLong={form.tooLong}
        value={notes}
      />
      <DeadlineField onChange={form.changeDeadline} value={deadline} />
      <DayRow busy={form.busy} onChange={form.pickDay} task={task} />
      <Button
        busy={form.busy}
        disabled={form.blocked}
        label={taskText.save}
        onPress={form.save}
        testID="task-save"
      />
      <Choices
        busy={form.busy}
        disabled={form.blocked}
        onBacklog={form.toBacklog}
        onToggleDone={form.toggleDone}
        task={task}
      />
      <Press busy={form.busy} face={styles.delete} onPress={form.askDelete} testID="task-delete">
        <Text style={styles.deleteText}>{taskText.delete}</Text>
      </Press>
    </SheetFrame>
  );
}

export function TaskSheet({ sheet }: { sheet: Extract<Sheet, { k: 'task' }> }) {
  const task = useTasks().find((t) => t.id === sheet.id);
  // The shell closes a sheet whose task is gone.
  return task ? <TaskForm task={task} /> : <SheetFrame title={taskText.heading} />;
}

const styles = StyleSheet.create({
  delete: { minHeight: 48, paddingHorizontal: 8, borderRadius: radii.button },
  deleteText: { ...type.count, color: colors.danger, textDecorationLine: 'underline' },
});
