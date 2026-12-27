/** The rows, in the prototype's order. */
import { commonText } from '../../domain/text';
import { BackupRow } from './settings/BackupRow';
import { CharacterRow } from './settings/CharacterRow';
import { NotionRow } from './settings/NotionRow';
import { ReminderRows } from './settings/ReminderRows';
import { RestoreRow } from './settings/RestoreRow';
import { WidgetRows } from './settings/WidgetRows';
import { SheetFrame } from './SheetFrame';

export function SettingsSheet() {
  return (
    <SheetFrame title={commonText.settings}>
      <ReminderRows />
      <NotionRow />
      <CharacterRow />
      <BackupRow />
      <RestoreRow />
      <WidgetRows />
    </SheetFrame>
  );
}
