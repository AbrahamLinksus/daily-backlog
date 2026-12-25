/** One unfinished task and its five choices, one tap each (prototype, SPEC F-5). */
import { StyleSheet, Text } from 'react-native';

import type { Task } from '../../../domain/task';
import { reviewText } from '../../../domain/textReminders';
import { colors, type } from '../../theme/tokens';
import { SheetFrame } from '../SheetFrame';
import { Choices } from './Choices';
import { useChoices } from './useChoices';

export function ReviewTask({ task, left }: { task: Task; left: number }) {
  const choices = useChoices(task.id);
  return (
    <SheetFrame title={task.title}>
      <Text style={styles.count}>{reviewText.leftToDecide(left)}</Text>
      <Choices choices={choices} task={task} />
    </SheetFrame>
  );
}

const styles = StyleSheet.create({ count: { ...type.count, color: colors.muted } });
