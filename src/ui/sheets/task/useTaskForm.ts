/** What is typed in the Task sheet, and what its buttons do (SPEC US-15). */
import { useLayoutEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { Keyboard } from 'react-native';

import type { Day } from '../../../domain/dates';
import { NOTES_MAX, textLength, titleOf, type Task } from '../../../domain/task';
import { saveFailedText } from '../../../domain/text';
import { useAction } from '../../hooks/useAction';
import { useNav } from '../../nav/NavContext';
import { useServices } from '../../services';
import { useSaving } from '../useSaving';
import { useUnsaved } from '../useUnsaved';
import { useSettled } from './useSettled';

interface Fields {
  title: string;
  notes: string;
  deadline: Day | null;
}

type Call = Parameters<ReturnType<typeof useAction>>[0];

const FIELDS: (keyof Fields)[] = ['title', 'notes', 'deadline'];

/** What a save sent, the task as it was then, and the fields not yet seen as saved. */
interface Sent {
  values: Fields;
  before: Fields;
  waiting: (keyof Fields)[];
}

/**
 * The task is read again apart from the save, and maybe after its answer. A typed value is held
 * until the task shows it (a title is saved trimmed) or something newer, so that the text from
 * before the save never comes back.
 */
function useRelease(task: Task, setDraft: Dispatch<SetStateAction<Partial<Fields>>>) {
  const [sent, setSent] = useState<Sent | null>(null);
  // Adjusted while drawing, so that no frame shows the field between the two.
  if (sent) {
    const { values, before, waiting } = sent;
    const saved: Fields = { ...values, title: titleOf(values.title) ?? values.title };
    const seen = waiting.filter(
      (key) => task[key] !== before[key] || task[key] === values[key] || task[key] === saved[key],
    );
    if (seen.length > 0) {
      setDraft((now) => {
        const next = { ...now };
        // A field typed in since it was sent stays.
        for (const key of seen) if (next[key] === values[key]) delete next[key];
        return next;
      });
      const left = waiting.filter((key) => !seen.includes(key));
      setSent(left.length > 0 ? { values, before, waiting: left } : null);
    }
  }
  return (values: Fields) => setSent({ values, before: task, waiting: FIELDS });
}

/**
 * Only the fields that were changed are held. The others show the task as it is now, so a change
 * made meanwhile appears, and they are handed back exactly as stored.
 */
function useDraft(task: Task) {
  const [draft, setDraft] = useState<Partial<Fields>>({});
  /** Counts what was typed, to see whether more came while a save ran. */
  const edits = useRef(0);
  // A dialog answers to the render that opened it; the task may have changed since.
  const newest = useRef(task);
  useLayoutEffect(() => {
    newest.current = task;
  }, [task]);
  const fields: Fields = {
    title: task.title,
    notes: task.notes,
    deadline: task.deadline,
    ...draft,
  };
  const change = <K extends keyof Fields>(key: K, value: Fields[K]) => {
    edits.current += 1;
    setDraft((now) => {
      const next: Partial<Fields> = { ...now, [key]: value };
      // Typed back to what is stored: the field follows the task again.
      if (value === newest.current[key]) delete next[key];
      return next;
    });
  };
  const release = useRelease(task, setDraft);
  const dirty =
    fields.title !== task.title || fields.notes !== task.notes || fields.deadline !== task.deadline;
  return { fields, change, release, dirty, edits };
}

export function useTaskForm(task: Task) {
  const { actions } = useServices();
  const run = useAction();
  const nav = useNav();
  const settled = useSettled();
  const { fields, change, release, dirty, edits } = useDraft(task);
  const running = useRef(false);
  /** The same for the buttons, which are disabled while a call runs. */
  const [busy, setBusy] = useState(false);
  useUnsaved(dirty);
  useSaving(busy);
  const blank = fields.title !== task.title && titleOf(fields.title) === null;
  // Saving changed notes over the limit would cut them. Untouched ones are saved as they are.
  const tooLong = fields.notes !== task.notes && textLength(fields.notes) > NOTES_MAX;

  const edit = async () => {
    const answer = await actions.edit(task.id, fields);
    if (answer.message !== saveFailedText) release(fields);
    return answer;
  };
  /** Before another action, whose message is then the only one shown. */
  const editQuietly = async () => {
    const answer = await edit();
    return answer.message === saveFailedText ? answer : undefined;
  };

  /** One at a time. The sheet closes once everything is saved, and otherwise keeps the text. */
  const act = async (call: Call, saveTypedFirst: boolean) => {
    if (running.current || !settled()) return;
    running.current = true;
    setBusy(true);
    const before = edits.current;
    const kept = !saveTypedFirst || (await run(editQuietly));
    const done = kept && (await run(call));
    running.current = false;
    setBusy(false);
    if (done && edits.current === before) nav.close();
  };

  const openOnTop = (k: 'pick' | 'delete') => {
    if (running.current || !settled()) return;
    Keyboard.dismiss();
    nav.open({ k, id: task.id });
  };

  return {
    fields,
    change,
    // The tap that opened the sheet must not clear the deadline with its second half.
    // A date from the dialog is always the owner's, also with a sheet that a link put over this one.
    changeDeadline: (day: Day | null) => {
      if (day !== null || settled()) change('deadline', day);
    },
    busy,
    tooLong,
    blocked: blank || tooLong,
    save: () => act(edit, false),
    toggleDone: () => act(() => actions.setDone(task.id, !task.done), dirty),
    toBacklog: () => act(() => actions.toBacklog(task.id), dirty),
    pickDay: () => openOnTop('pick'),
    askDelete: () => openOnTop('delete'),
  };
}
