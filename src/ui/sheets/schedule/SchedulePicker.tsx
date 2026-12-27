/** The days, "Later" with its date, the time and what is wrong with the choice (prototype). */
import { addDays, type Day } from '../../../domain/dates';
import { afterDeadline } from '../../../domain/day';
import { tasksOn } from '../../../domain/rank';
import type { Task } from '../../../domain/task';
import { clockText, commonText, longDate, scheduleText } from '../../../domain/text';
import { DayPicker } from '../../components/DayPicker';
import { PickerField } from '../../components/DeadlineField';
import { Notice } from '../../components/Notice';
import { useDialogs } from '../../hooks/useDialogs';
import { useNow } from '../../hooks/useNow';
import type { Choice } from './useWhen';

/** What the picker reads of a choice, and how it changes it. */
type Shown = Pick<Choice, 'day' | 'time' | 'later' | 'refusals' | 'change'>;

/** Today and the six days after it. */
const DAYS = 7;

interface Props {
  tasks: Task[];
  choice: Shown;
  deadline: Day | null;
  /** True where a second tap on the chosen day takes it back. */
  optional?: boolean;
}

function LaterDate({ choice, today }: { choice: Shown; today: Day }) {
  const { pickDate } = useDialogs();
  // A dialog closed without a choice changes nothing.
  const pick = async () => {
    const day = await pickDate(choice.day, today);
    if (day !== null) choice.change({ day, later: true });
  };
  return (
    <PickerField
      empty={scheduleText.chooseDate}
      label={scheduleText.dateField}
      onPick={pick}
      testID="date"
      value={choice.day === null ? null : longDate(choice.day)}
    />
  );
}

function ReminderTime({ choice }: { choice: Shown }) {
  const { pickTime } = useDialogs();
  const pick = async () => {
    const time = await pickTime(choice.time);
    if (time !== null) choice.change({ time });
  };
  return (
    <PickerField
      empty={commonText.noReminder}
      label={scheduleText.timeField}
      onClear={{ label: scheduleText.clearReminder, run: () => choice.change({ time: null }) }}
      onPick={pick}
      testID="time"
      value={choice.time === null ? null : clockText(choice.time)}
    />
  );
}

export function SchedulePicker({ tasks, choice, deadline, optional = false }: Props) {
  const today = useNow().day;
  const { pickDate } = useDialogs();
  const days = Array.from({ length: DAYS }, (_, index) => {
    const day = addDays(today, index);
    return { day, count: tasksOn(tasks, day).length };
  });
  const select = (day: Day) =>
    choice.change({ day: optional && choice.day === day ? null : day, later: false });
  // "Later" opens the calendar at once. A date already taken from it stays if the dialog is closed.
  const later = async () => {
    const kept = choice.later ? choice.day : null;
    choice.change({ later: true, day: kept });
    const day = await pickDate(kept, today);
    if (day !== null) choice.change({ day, later: true });
  };
  return (
    <>
      <DayPicker
        days={days}
        later={choice.later}
        onLater={later}
        onSelect={select}
        selected={choice.later ? null : choice.day}
      />
      {choice.later ? <LaterDate choice={choice} today={today} /> : null}
      {choice.day === null ? null : <ReminderTime choice={choice} />}
      {deadline !== null && afterDeadline(choice.day, deadline) ? (
        <Notice message={scheduleText.afterDeadline(deadline)} />
      ) : null}
      {choice.refusals > 0 ? (
        <Notice key={choice.refusals} message={scheduleText.timePassed} />
      ) : null}
    </>
  );
}
