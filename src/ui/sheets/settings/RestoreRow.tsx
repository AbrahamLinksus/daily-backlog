/** The way to the Restore sheet. */
import { spokenAction } from '../../../domain/text';
import { restoreText } from '../../../domain/textBackup';
import { reminderSettingsText } from '../../../domain/textReminders';
import { useNav } from '../../nav/NavContext';
import { SettingRow } from './SettingRow';

export function RestoreRow() {
  const nav = useNav();
  return (
    <SettingRow
      action={{
        text: reminderSettingsText.open,
        label: spokenAction(reminderSettingsText.open, restoreText.heading),
        // Over Settings, so that closing it comes back here.
        onPress: () => nav.open({ k: 'restore' }),
        testID: 'settings-restore',
      }}
      note={restoreText.note}
      title={restoreText.heading}
    />
  );
}
