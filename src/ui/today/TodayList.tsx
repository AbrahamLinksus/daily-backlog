import { useState } from 'react';
import { View } from 'react-native';

import type { Now } from '../../domain/dates';
import { isLate } from '../../domain/day';
import type { Task } from '../../domain/task';
import { dueText, taskMetaText } from '../../domain/text';
import { TaskRow, type MetaPart } from '../components/TaskRow';

interface Props {
  rows: Task[];
  now: Now;
  onToggle: (task: Task) => Promise<unknown> | undefined;
  onOpen: (id: string) => Promise<void> | undefined;
}

function metaOf(task: Task, now: Now): MetaPart[] {
  const parts: MetaPart[] = [];
  if (task.time) parts.push({ text: taskMetaText.time(task.time, isLate(task, now)) });
  const due = dueText(task, now.day);
  if (due) parts.push(due);
  return parts;
}

/** Today's tasks, as ranked. One that arrives while the screen is open slides in. */
export function TodayList({ rows, now, onToggle, onOpen }: Props) {
  const [atFirst] = useState(() => new Set(rows.map((task) => task.id)));
  return (
    <View testID="today-list">
      {rows.map((task, index) => (
        <TaskRow
          key={task.id}
          done={task.done}
          first={index === 0}
          fresh={!atFirst.has(task.id)}
          meta={metaOf(task, now)}
          onOpen={() => onOpen(task.id)}
          onToggle={() => onToggle(task)}
          overCharacter
          testID={`today-${task.id}`}
          title={task.title}
        />
      ))}
    </View>
  );
}
