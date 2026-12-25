/** What New task holds, and adding it (SPEC US-03). */
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import type { TextInput } from 'react-native';

import type { Day } from '../../../domain/dates';
import { titleOf } from '../../../domain/task';
import { useAction } from '../../hooks/useAction';
import { useTasks } from '../../hooks/useTasks';
import { useServices } from '../../services';
import { useSaving } from '../useSaving';
import { useUnsaved } from '../useUnsaved';
import { NO_DAY, useWhen } from './useWhen';

export function useAddForm() {
  const { actions } = useServices();
  const run = useAction();
  const tasks = useTasks();
  const choice = useWhen(NO_DAY);
  const [title, setTitle] = useState('');
  const [deadline, setDeadline] = useState<Day | null>(null);
  const field = useRef<ComponentRef<typeof TextInput>>(null);
  // The keyboard's enter key and the button both add, so one guard covers the two.
  const adding = useRef(false);
  const [saves, setSaves] = useState(0);
  // After a save the guard opens only once the emptied title is drawn: until then the handlers on
  // screen still hold the old title.
  useEffect(() => {
    adding.current = false;
  }, [saves]);
  const empty = titleOf(title) === null;
  useUnsaved(title !== '' || deadline !== null || choice.day !== null);
  const [saving, setSaving] = useState(false);
  useSaving(saving);

  const add = async (anyway = false) => {
    if (adding.current || empty || !choice.allows(tasks, anyway)) return;
    adding.current = true;
    const { day, time, later } = choice;
    const input = { title, day, time: day === null ? null : time, deadline };
    setSaving(true);
    const saved = await run(() => actions.add(input));
    setSaving(false);
    if (!saved) {
      adding.current = false;
      return;
    }
    // What was typed or chosen while it was saving stays.
    setTitle((now) => (now === title ? '' : now));
    setDeadline((now) => (now === deadline ? null : now));
    choice.reset({ day, time, later });
    setSaves((count) => count + 1);
    field.current?.focus();
  };

  return { tasks, choice, title, setTitle, deadline, setDeadline, field, empty, add };
}
