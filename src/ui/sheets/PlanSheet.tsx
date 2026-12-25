/** Tomorrow's tasks, tapped in from the backlog (prototype, SPEC F-5). Also the review's end. */
import { useRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { addDays, type Day } from '../../domain/dates';
import { DAY_LIMIT } from '../../domain/day';
import { backlogOf, tasksOn } from '../../domain/rank';
import type { Task } from '../../domain/task';
import { scheduleText, spokenAction } from '../../domain/text';
import { planText } from '../../domain/textReminders';
import { Button } from '../components/Button';
import { Press } from '../components/Press';
import { IGNORED } from '../components/useOnce';
import { useAction } from '../hooks/useAction';
import { useNow } from '../hooks/useNow';
import { useTasks } from '../hooks/useTasks';
import { useNav } from '../nav/NavContext';
import { useToast } from '../nav/ToastContext';
import { useServices } from '../services';
import { colors, radii, type } from '../theme/tokens';
import { useTapGuard } from '../today/useTapGuard';
import { SheetFrame } from './SheetFrame';
import { useSettled } from './task/useSettled';

/** How much of the backlog is offered, its most pressing first, as the prototype draws it. */
const OFFERED = 8;

function usePlan() {
  const tasks = useTasks();
  const today = useNow().day;
  const day = addDays(today, 1);
  const planned = tasksOn(tasks, day);
  const offered = backlogOf(tasks).slice(0, OFFERED);
  const { actions } = useServices();
  const run = useAction();
  const nav = useNav();
  const toast = useToast();
  const settled = useSettled();
  // A tapped task leaves the list and another comes under the same finger.
  const guard = useTapGuard([...offered, ...planned].map((t) => t.id).join());

  /** Adds still being saved, which the count of Finish would miss. */
  const saving = useRef(0);

  const add = (task: Task) => {
    if (!settled() || !guard.allows(task.id)) return IGNORED;
    saving.current += 1;
    const added = run(() => actions.schedule(task.id, day, null)).then(() => {
      saving.current -= 1;
    });
    return guard.hold(task.id, added);
  };
  const finish = () => {
    // Nor just after rows moved, when Finish may have come under the finger.
    if (!settled() || saving.current > 0 || !guard.allows('finish')) return IGNORED;
    nav.close();
    toast(planText.planned(day, planned.length));
    return undefined;
  };
  return { today, day, planned, offered, add, finish };
}

interface OfferedProps {
  task: Task;
  today: Day;
  day: Day;
  onPress: () => void | Promise<unknown>;
}

function Offered({ task, today, day, onPress }: OfferedProps) {
  return (
    <Press
      face={styles.pick}
      label={spokenAction(scheduleText.addTo(day, today), task.title)}
      onPress={onPress}
      testID={`plan-${task.id}`}
    >
      <Text style={styles.pickText}>{task.title}</Text>
    </Press>
  );
}

export function PlanSheet() {
  const { today, day, planned, offered, add, finish } = usePlan();
  return (
    <SheetFrame title={planText.heading(day)}>
      <Text style={styles.count}>{planText.count(planned.length, DAY_LIMIT)}</Text>
      <Text style={styles.body}>
        {planned.length
          ? planText.alreadyPlanned(planned.map((t) => t.title))
          : planText.nothingPlanned}
      </Text>
      <View style={styles.column}>
        {offered.map((task) => (
          <Offered day={day} key={task.id} onPress={() => add(task)} task={task} today={today} />
        ))}
        {offered.length ? null : <Text style={styles.body}>{planText.emptyBacklog}</Text>}
      </View>
      {planned.length > DAY_LIMIT ? (
        <Text accessibilityLiveRegion="polite" style={styles.tooMany}>
          {planText.tooMany(DAY_LIMIT)}
        </Text>
      ) : null}
      <Button label={planText.finish} onPress={finish} snug testID="plan-finish" />
    </SheetFrame>
  );
}

const styles = StyleSheet.create({
  count: { ...type.count, color: colors.muted },
  body: { ...type.body, color: colors.text },
  column: { gap: 8 },
  pick: {
    flexGrow: 0,
    alignItems: 'stretch',
    minHeight: 52,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: radii.button,
    borderWidth: 2,
    borderColor: colors.control,
  },
  pickText: { ...type.body, color: colors.text },
  tooMany: { ...type.body, color: colors.danger },
});
