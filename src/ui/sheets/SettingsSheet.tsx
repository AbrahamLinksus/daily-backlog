/** Only rows that work: Notion and backup add theirs with their tasks. */
import { commonText } from '../../domain/text';
import { CharacterRow } from './settings/CharacterRow';
import { ReminderRows } from './settings/ReminderRows';
import { WidgetRows } from './settings/WidgetRows';
import { SheetFrame } from './SheetFrame';

export function SettingsSheet() {
  return (
    <SheetFrame title={commonText.settings}>
      <ReminderRows />
      <CharacterRow />
      <WidgetRows />
    </SheetFrame>
  );
}
