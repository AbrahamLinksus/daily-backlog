/** Times, switches and the way to Reminder setup. With Reminders off the rows stay as they are. */
import { useEffect, useState } from 'react';
import { StyleSheet, Text } from 'react-native';

import { spokenAction } from '../../../domain/text';
import { reminderSettingsText, reminderSetupText } from '../../../domain/textReminders';
import { useSetting } from '../../hooks/useSetting';
import { useNav } from '../../nav/NavContext';
import { colors, type } from '../../theme/tokens';
import { ANSWER_LIMIT_MS, startLimit } from '../characters/withLimit';
import { SettingRow } from './SettingRow';
import { SwitchSettingRow } from './SwitchSettingRow';
import { TimeSettingRow } from './TimeSettingRow';

/** True when a setting behind these rows has still not been read after the limit. */
function useUnreadable(): boolean {
  const values = [
    useSetting('morning'),
    useSetting('evening'),
    useSetting('remindersOn'),
    useSetting('characterSoundsOn'),
    // Its switch is further down, under the same message.
    useSetting('hideNamesOnWidget'),
  ];
  const unread = values.includes(undefined);
  const [late, setLate] = useState(false);
  useEffect(
    () => (unread ? startLimit(ANSWER_LIMIT_MS, () => setLate(true)) : undefined),
    [unread],
  );
  return unread && late;
}

export function ReminderRows() {
  const nav = useNav();
  const unreadable = useUnreadable();
  return (
    <>
      {unreadable ? (
        <Text accessibilityLiveRegion="polite" style={styles.message}>
          {reminderSetupText.checkFailed}
        </Text>
      ) : null}
      <TimeSettingRow which="morning" />
      <TimeSettingRow which="evening" />
      <SwitchSettingRow setting="remindersOn" />
      <SwitchSettingRow setting="characterSoundsOn" />
      <SettingRow
        action={{
          text: reminderSettingsText.open,
          label: spokenAction(reminderSettingsText.open, reminderSettingsText.setup),
          // Over Settings, so that closing it comes back here.
          onPress: () => nav.open({ k: 'reminderSetup' }),
          testID: 'settings-setup',
        }}
        note={reminderSettingsText.setupNote}
        title={reminderSettingsText.setup}
      />
    </>
  );
}

const styles = StyleSheet.create({
  message: { ...type.message, color: colors.text },
});
