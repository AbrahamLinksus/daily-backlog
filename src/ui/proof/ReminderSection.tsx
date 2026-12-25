import { Text, View } from 'react-native';

import { saveFailedText } from '../../domain/text';
import { Button } from '../components/Button';
import { useServices, type Services } from '../services';
import { dueSentence } from './format';
import { NoticeLine, Section } from './parts';
import { styles } from './styles';
import { useAction, type Notice } from './useAction';

const MINUTES = [2, 7, 60];
const MAY_NOT_APPEAR = 'It may not appear: a permission or category is off.';

/** Battery is left out: a restricted app still shows its alarms. */
async function somethingOff(reminders: Services['reminders']): Promise<boolean> {
  try {
    const status = await reminders.status();
    return !(status.notifications && status.channelOn && status.exactAlarms);
  } catch {
    // The reminder is saved all the same, and the permissions list shows its own error.
    return false;
  }
}

export function ReminderSection() {
  const { proof, reminders } = useServices();
  const { busy, notice, run } = useAction();

  const set = (minutes: number) =>
    run(async (): Promise<Notice> => {
      const { dueAt, problem } = await proof.setReminder(minutes);
      if (problem) return { text: problem, bad: true, retried: true };
      const saved = { text: dueSentence(dueAt, minutes), bad: false };
      return (await somethingOff(reminders)) ? { ...saved, warning: MAY_NOT_APPEAR } : saved;
    }, saveFailedText);

  return (
    <Section title="Test reminder">
      <Text style={styles.muted}>
        Each one adds the sample task “Water the plants”. The widget shows it on the day it is due.
      </Text>
      <View style={styles.row}>
        {MINUTES.map((minutes) => (
          <View key={minutes} style={styles.cell}>
            <Button
              label={`${minutes} min`}
              spoken={`Set a reminder in ${minutes} minutes`}
              testID={`reminder-${minutes}`}
              disabled={busy}
              onPress={() => void set(minutes)}
            />
          </View>
        ))}
      </View>
      <NoticeLine notice={notice} testID="reminder-notice" warningID="reminder-warning" />
    </Section>
  );
}
