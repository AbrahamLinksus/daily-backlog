/** Pick a day for one task, headed by its title (prototype, US-04). */
import type { Day } from '../../domain/dates';
import { labelsFor } from '../../domain/labels';
import { tasksOn } from '../../domain/rank';
import type { Task } from '../../domain/task';
import { commonText, scheduleText } from '../../domain/text';
import { Button } from '../components/Button';
import { PunButton } from '../components/PunButton';
import { useNow } from '../hooks/useNow';
import { useTasks } from '../hooks/useTasks';
import type { Sheet } from '../nav/navReducer';
import { FullDayWarning } from './schedule/FullDayWarning';
import { SchedulePicker } from './schedule/SchedulePicker';
import { usePickForm } from './schedule/usePickForm';
import { SheetFrame } from './SheetFrame';

interface SubmitProps {
  task: Task;
  day: Day | null;
  onPress: () => Promise<void>;
}

/** The task's own pun over the plain words; a task with plain labels gets the words alone. */
function Submit({ task, day, onPress }: SubmitProps) {
  const today = useNow().day;
  if (day === null) {
    return (
      <Button disabled label={scheduleText.chooseDay} onPress={onPress} testID="pick-submit" />
    );
  }
  const action = scheduleText.scheduleFor(day, today);
  if (task.plainLabels) return <Button label={action} onPress={onPress} testID="pick-submit" />;
  return (
    <PunButton
      action={action}
      look="primary"
      onPress={onPress}
      pun={labelsFor(task).pick}
      testID="pick-submit"
      title={task.title}
    />
  );
}

function PickForm({ task, inReview }: { task: Task; inReview: boolean }) {
  const today = useNow().day;
  const form = usePickForm(task, inReview);
  const { choice } = form;
  const fullDay = choice.fullDay(form.others);
  return (
    <SheetFrame title={task.title}>
      <SchedulePicker choice={choice} deadline={task.deadline} tasks={form.tasks} />
      {fullDay !== null ? (
        <FullDayWarning
          heading={scheduleText.fullDay(fullDay, tasksOn(form.others, fullDay).length, today)}
          onAnother={choice.another}
          onAnyway={() => form.schedule(true)}
        />
      ) : (
        <Submit day={choice.day} onPress={() => form.schedule()} task={task} />
      )}
    </SheetFrame>
  );
}

export function PickSheet({ sheet }: { sheet: Extract<Sheet, { k: 'pick' }> }) {
  const task = useTasks().find((t) => t.id === sheet.id);
  // The shell closes a sheet whose task is gone.
  return task ? (
    <PickForm inReview={sheet.inReview ?? false} task={task} />
  ) : (
    <SheetFrame title={commonText.pickDay} />
  );
}
