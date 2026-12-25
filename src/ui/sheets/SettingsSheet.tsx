/** Only rows that work: Notion, backup and the widget add theirs with their tasks. */
import { commonText } from '../../domain/text';
import { CharacterRow } from './settings/CharacterRow';
import { ReminderRows } from './settings/ReminderRows';
import { SheetFrame } from './SheetFrame';

export function SettingsSheet() {
  return (
    <SheetFrame title={commonText.settings}>
      <ReminderRows />
      <CharacterRow />
    </SheetFrame>
  );
}
