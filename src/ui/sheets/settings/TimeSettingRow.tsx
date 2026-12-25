/** The time of the morning summary or the evening review. */
import { reminderSettingsText } from '../../../domain/textReminders';
import { clockText } from '../../../domain/text';
import { useDialogs } from '../../hooks/useDialogs';
import { useServices } from '../../services';
import { SettingRow } from './SettingRow';
import { useSavedSetting } from './useSavedSetting';

export function TimeSettingRow({ which }: { which: 'morning' | 'evening' }) {
  const { reminders } = useServices();
  const { pickTime } = useDialogs();
  const { value, change } = useSavedSetting(which, (time) => reminders.setTime(which, time));
  const spoken = reminderSettingsText[`${which}Time`];

  const choose = async () => {
    const picked = await pickTime(value ?? null);
    if (picked !== null && picked !== value) await change(picked);
  };

  return (
    <SettingRow
      action={
        value === undefined
          ? undefined
          : {
              text: clockText(value),
              label: `${spoken}, ${clockText(value)}`,
              onPress: choose,
              testID: `settings-${which}`,
            }
      }
      note={reminderSettingsText[`${which}Note`]}
      title={reminderSettingsText[which]}
    />
  );
}
