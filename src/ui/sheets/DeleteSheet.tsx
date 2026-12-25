/** Asks before a task is deleted, and names it (prototype, US-16). */
import { useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { Task } from '../../domain/task';
import { commonText, deleteText } from '../../domain/text';
import { Button } from '../components/Button';
import { Press } from '../components/Press';
import { useAction } from '../hooks/useAction';
import { useTasks } from '../hooks/useTasks';
import { useNav } from '../nav/NavContext';
import type { Sheet } from '../nav/navReducer';
import { useServices } from '../services';
import { colors, radii, type } from '../theme/tokens';
import { SheetFrame } from './SheetFrame';
import { useSettled } from './task/useSettled';
import { useStacked } from './task/useStacked';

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

function Question({ task }: { task: Task }) {
  const { busy, cancel, confirm } = useDelete(task.id);
  const stacked = useStacked();
  const cell = !stacked && styles.half;
  return (
    <SheetFrame close={false} title={deleteText.title}>
      <Text style={styles.body}>{deleteText.body(task.title)}</Text>
      <View style={stacked ? styles.column : styles.row} testID="delete-choices">
        <View style={cell}>
          <Button
            busy={busy}
            label={commonText.cancel}
            onPress={cancel}
            outline
            testID="delete-cancel"
          />
        </View>
        <View style={cell}>
          <Press
            face={styles.confirm}
            onPress={confirm}
            ripple={colors.bg}
            style={styles.fill}
            testID="delete-confirm"
          >
            <Text style={styles.confirmText}>{deleteText.confirm}</Text>
          </Press>
        </View>
      </View>
    </SheetFrame>
  );
}

export function DeleteSheet({ sheet }: { sheet: Extract<Sheet, { k: 'delete' }> }) {
  const task = useTasks().find((t) => t.id === sheet.id);
  // The shell closes a sheet whose task is gone.
  return task ? <Question task={task} /> : <SheetFrame close={false} title={deleteText.title} />;
}

const styles = StyleSheet.create({
  body: { ...type.body, color: colors.text },
  row: { flexDirection: 'row', gap: 10 },
  column: { gap: 10 },
  half: { flex: 1 },
  fill: { flexGrow: 1 },
  confirm: {
    minHeight: 52,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: radii.button,
    backgroundColor: colors.danger,
  },
  confirmText: { ...type.button, color: colors.bg, textAlign: 'center' },
});
