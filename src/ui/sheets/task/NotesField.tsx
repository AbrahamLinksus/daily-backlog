/** The notes, with their count over the limit and, when that stops a save, what to do. */
import { useEffect } from 'react';
import { AccessibilityInfo } from 'react-native';

import { NOTES_MAX, textLength, type Task } from '../../../domain/task';
import { scheduleText, taskText } from '../../../domain/text';
import { TextField } from '../../components/TextField';

interface Props {
  task: Task;
  value: string;
  /** True when these changed notes are too long to save. */
  tooLong: boolean;
  onChange: (text: string) => void;
}

export function NotesField({ task, value, tooLong, onChange }: Props) {
  const length = textLength(value);
  const count = tooLong ? taskText.notesTooLong : scheduleText.titleCounter;
  // Said once when it starts to apply, not at every letter.
  useEffect(() => {
    if (tooLong) AccessibilityInfo.announceForAccessibility(taskText.shortenNotes);
  }, [tooLong]);
  return (
    <TextField
      label={taskText.notesField}
      // Longer text from Notion is shown whole; the box does not cut it.
      maxLength={Math.max(NOTES_MAX, task.notes.length, value.length)}
      multiline
      onChangeText={onChange}
      testID="task-notes"
      value={value}
      {...(length > NOTES_MAX ? { note: count(length, NOTES_MAX) } : {})}
    />
  );
}
