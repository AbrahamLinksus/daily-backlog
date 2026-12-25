/** The Reminders or the Character sounds switch. */
import { reminderSettingsText } from '../../../domain/textReminders';
import { SwitchRow } from '../../components/SwitchRow';
import { useServices } from '../../services';
import { SettingRow } from './SettingRow';
import { useSavedSetting } from './useSavedSetting';

const ROWS = {
  remindersOn: { words: 'reminders', save: 'setRemindersOn' },
  characterSoundsOn: { words: 'sounds', save: 'setCharacterSoundsOn' },
} as const;

export function SwitchSettingRow({ setting }: { setting: keyof typeof ROWS }) {
  const { reminders } = useServices();
  const { words, save } = ROWS[setting];
  const { value, change } = useSavedSetting(setting, (on) => reminders[save](on));
  const title = reminderSettingsText[words];
  const note = reminderSettingsText[`${words}Note`];
  // No switch before the value is known: it would be read out as off.
  if (value === undefined) return <SettingRow note={note} title={title} />;
  return (
    <SwitchRow
      note={note}
      on={value}
      onChange={change}
      testID={`settings-${words}`}
      title={title}
    />
  );
}
