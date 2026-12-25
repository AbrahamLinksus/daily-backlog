/** Tomorrow and done carry the task's puns, unless it has plain labels (SPEC F-7). */
import { StyleSheet, Text, View } from 'react-native';

import { addDays } from '../../../domain/dates';
import { labelsFor, plainAction } from '../../../domain/labels';
import type { Task } from '../../../domain/task';
import { taskText } from '../../../domain/text';
import { reviewText } from '../../../domain/textReminders';
import { Button } from '../../components/Button';
import { Press } from '../../components/Press';
import { PunButton } from '../../components/PunButton';
import { useNow } from '../../hooks/useNow';
import { colors, radii, type } from '../../theme/tokens';
import type { ReviewChoices } from './useChoices';

interface PunnedProps {
  task: Task;
  pun: string;
  action: string;
  look: 'primary' | 'ghost';
  testID: string;
  onPress: () => void | Promise<unknown>;
}

function Punned({ task, pun, action, look, ...press }: PunnedProps) {
  if (task.plainLabels) {
    return <Button {...press} label={action} outline={look === 'ghost'} snug />;
  }
  return (
    <PunButton
      {...press}
      action={action}
      look={look}
      pun={pun}
      style={styles.snug}
      title={task.title}
    />
  );
}

export function Choices({ task, choices }: { task: Task; choices: ReviewChoices }) {
  const tomorrow = addDays(useNow().day, 1);
  const labels = labelsFor(task);
  return (
    <View style={styles.column}>
      <Punned
        action={plainAction('tomorrow', tomorrow)}
        look="primary"
        onPress={choices.tomorrow}
        pun={labels.tomorrow}
        task={task}
        testID="review-tomorrow"
      />
      <Button
        label={reviewText.anotherDay}
        onPress={choices.anotherDay}
        outline
        snug
        testID="review-another-day"
      />
      <Button
        label={taskText.toBacklog}
        onPress={choices.toBacklog}
        outline
        snug
        testID="review-backlog"
      />
      <Punned
        action={reviewText.didThis}
        look="ghost"
        onPress={choices.done}
        pun={labels.done}
        task={task}
        testID="review-done"
      />
      <Press face={styles.delete} onPress={choices.remove} testID="review-delete">
        <Text style={styles.deleteText}>{reviewText.delete}</Text>
      </Press>
    </View>
  );
}

const styles = StyleSheet.create({
  column: { gap: 8 },
  snug: { flexGrow: 0 },
  delete: {
    flexGrow: 0,
    minHeight: 52,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: radii.button,
    borderWidth: 2,
    borderColor: colors.control,
  },
  deleteText: { ...type.button, color: colors.danger, textAlign: 'center' },
});
