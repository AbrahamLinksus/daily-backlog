/** New task: a title is enough, and the sheet stays for the next one (prototype, US-03). */
import { useState } from 'react';
import { Keyboard } from 'react-native';

import { tasksOn } from '../../domain/rank';
import { TITLE_COUNTER_FROM, TITLE_MAX } from '../../domain/task';
import { commonText, scheduleText } from '../../domain/text';
import { Button } from '../components/Button';
import { DeadlineField } from '../components/DeadlineField';
import { TextField } from '../components/TextField';
import { useNow } from '../hooks/useNow';
import { FullDayWarning } from './schedule/FullDayWarning';
import { SchedulePicker } from './schedule/SchedulePicker';
import { useAddForm } from './schedule/useAddForm';
import { SheetFrame } from './SheetFrame';

export function AddSheet() {
  const { field, ...form } = useAddForm();
  const { choice, title } = form;
  const today = useNow().day;
  const fullDay = choice.fullDay(form.tasks);
  const [planning, setPlanning] = useState(false);
  const plan = () => {
    Keyboard.dismiss();
    setPlanning(true);
  };
  // As the box counts it, so that the two agree at the limit.
  const counted = title.length;
  return (
    <SheetFrame title={scheduleText.newTask}>
      <TextField
        autoFocus
        label={scheduleText.titleField}
        maxLength={TITLE_MAX}
        onChangeText={form.setTitle}
        onSubmitEditing={() => void form.add()}
        ref={field}
        submitBehavior="submit"
        testID="add-title"
        value={title}
        {...(counted >= TITLE_COUNTER_FROM
          ? { note: scheduleText.titleCounter(counted, TITLE_MAX) }
          : {})}
      />
      <DeadlineField onChange={form.setDeadline} value={form.deadline} />
      {planning ? (
        <SchedulePicker choice={choice} deadline={form.deadline} optional tasks={form.tasks} />
      ) : (
        <Button label={commonText.pickDay} onPress={plan} outline testID="add-plan" />
      )}
      {fullDay !== null ? (
        <FullDayWarning
          disabled={form.empty}
          heading={scheduleText.fullDay(fullDay, tasksOn(form.tasks, fullDay).length, today)}
          onAnother={choice.another}
          onAnyway={() => form.add(true)}
        />
      ) : (
        <Button
          disabled={form.empty}
          label={scheduleText.addTo(choice.day, today)}
          onPress={() => form.add()}
          testID="add-submit"
        />
      )}
    </SheetFrame>
  );
}
