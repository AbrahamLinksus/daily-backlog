/** The Reminders, Character sounds or Hide task names on widget switch. */
import { reminderSettingsText, widgetSettingsText } from '../../../domain/textReminders';
import { SwitchRow } from '../../components/SwitchRow';
import { useServices } from '../../services';
import { SettingRow } from './SettingRow';
import { useSavedSetting } from './useSavedSetting';

const ROWS = {
  remindersOn: {
    id: 'reminders',
    title: reminderSettingsText.reminders,
    note: reminderSettingsText.remindersNote,
    save: 'setRemindersOn',
  },
  characterSoundsOn: {
    id: 'sounds',
    title: reminderSettingsText.sounds,
    note: reminderSettingsText.soundsNote,
    save: 'setCharacterSoundsOn',
  },
  hideNamesOnWidget: {
    id: 'hide-names',
    title: widgetSettingsText.hideNames,
    note: widgetSettingsText.hideNamesNote,
    save: 'setHideNamesOnWidget',
  },
} as const;

export function SwitchSettingRow({ setting }: { setting: keyof typeof ROWS }) {
  const { reminders } = useServices();
  const { id, title, note, save } = ROWS[setting];
  const { value, change } = useSavedSetting(setting, (on) => reminders[save](on));
  // No switch before the value is known: it would be read out as off.
  if (value === undefined) return <SettingRow note={note} title={title} />;
  return (
    <SwitchRow note={note} on={value} onChange={change} testID={`settings-${id}`} title={title} />
  );
}
