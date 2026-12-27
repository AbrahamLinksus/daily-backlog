/** Only rows that work: Notion adds its own with its task. */
import { commonText } from '../../domain/text';
import { BackupRow } from './settings/BackupRow';
import { CharacterRow } from './settings/CharacterRow';
import { ReminderRows } from './settings/ReminderRows';
import { RestoreRow } from './settings/RestoreRow';
import { WidgetRows } from './settings/WidgetRows';
import { SheetFrame } from './SheetFrame';

export function SettingsSheet() {
  return (
    <SheetFrame title={commonText.settings}>
      <ReminderRows />
      <CharacterRow />
      <BackupRow />
      <RestoreRow />
      <WidgetRows />
    </SheetFrame>
  );
}
