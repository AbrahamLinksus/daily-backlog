/** Asks before a task is deleted, and names it (prototype, US-16). */
import { useRef, useState } from 'react';

import type { Task } from '../../domain/task';
import { commonText, deleteText } from '../../domain/text';
import { useAction } from '../hooks/useAction';
import { useTasks } from '../hooks/useTasks';
import { useNav } from '../nav/NavContext';
import type { Sheet } from '../nav/navReducer';
import { useServices } from '../services';
import { Question } from './Question';
import { SheetFrame } from './SheetFrame';
import { useSettled } from './task/useSettled';

function useDelete(id: string) {
  const { actions } = useServices();
  const run = useAction();
  const nav = useNav();
  const settled = useSettled();
  const deleting = useRef(false);
  const [busy, setBusy] = useState(false);

  const cancel = () => {
    if (!deleting.current && settled()) nav.close();
  };
  const confirm = async () => {
    if (deleting.current || !settled()) return;
    deleting.current = true;
    setBusy(true);
    const removed = await run(() => actions.remove(id));
    deleting.current = false;
    setBusy(false);
    if (removed) nav.close();
  };
  return { busy, cancel, confirm };
}

function DeleteQuestion({ task }: { task: Task }) {
  const { busy, cancel, confirm } = useDelete(task.id);
  return (
    <Question
      body={deleteText.body(task.title)}
      busy={busy}
      risky={{ label: deleteText.confirm, onPress: confirm, testID: 'delete-confirm' }}
      safe={{ label: commonText.cancel, onPress: cancel, testID: 'delete-cancel' }}
      testID="delete-choices"
      title={deleteText.title}
    />
  );
}

export function DeleteSheet({ sheet }: { sheet: Extract<Sheet, { k: 'delete' }> }) {
  const task = useTasks().find((t) => t.id === sheet.id);
  // The shell closes a sheet whose task is gone.
  return task ? (
    <DeleteQuestion task={task} />
  ) : (
    <SheetFrame close={false} title={deleteText.title} />
  );
}
