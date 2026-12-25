/** What reminders need from the phone, and a test of them (LLD 6.5 and 9.2). */
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  AppState,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';

import type { ReminderStatus } from '../../domain/alarmPlan';
import { commonText, spokenAction } from '../../domain/text';
import { reminderSetupText } from '../../domain/textReminders';
import { Button } from '../components/Button';
import { Press } from '../components/Press';
import { useServices, type Services } from '../services';
import { colors, LARGE_TEXT, radii, type } from '../theme/tokens';
import { useLoad } from '../useLoad';
import { withLimit } from './characters/withLimit';
import { SheetFrame } from './SheetFrame';

type Page = keyof typeof reminderSetupText.rows;

const ROWS: readonly (readonly [Page, keyof ReminderStatus])[] = [
  ['notifications', 'notifications'],
  ['channel', 'channelOn'],
  ['exactAlarms', 'exactAlarms'],
  ['battery', 'batteryUnrestricted'],
];

/**
 * The phone's answer, read on opening and on each return to the app. `checking` is true while a
 * return is being read, when an old "On" may no longer hold.
 */
function useReminderStatus() {
  const { reminders } = useServices();
  const read = useCallback(() => withLimit(reminders.status()), [reminders]);
  const { state, reload } = useLoad(read);
  const [checking, setChecking] = useState(false);
  const latest = useRef(0);
  useEffect(() => {
    const returned = AppState.addEventListener('change', (next) => {
      if (next !== 'active') return;
      const turn = (latest.current += 1);
      setChecking(true);
      void reload().then(() => {
        if (turn === latest.current) setChecking(false);
      });
    });
    return () => returned.remove();
  }, [reload]);
  return { state, checking, reload };
}

interface RowProps {
  page: Page;
  /** Undefined while the answer is not known. */
  on: boolean | undefined;
}

/** Opens a row's Android page. `error` stays on a row that is off until a tap or an On. */
function useOpenPage(page: Page, on: boolean | undefined) {
  const { reminders } = useServices();
  const [failed, setFailed] = useState(false);
  // Adjusted while drawing, so that no frame shows On beside an old error.
  if (failed && on) setFailed(false);
  const open = async () => {
    setFailed(false);
    try {
      await reminders.open(page);
    } catch {
      setFailed(true);
      AccessibilityInfo.announceForAccessibility(reminderSetupText.checkFailed);
    }
  };
  return { open, error: failed && on === false ? reminderSetupText.checkFailed : null };
}

/** A screen reader reads the words with the state as one, or the words and then Turn on. */
function Row({ page, on }: RowProps) {
  const { open, error } = useOpenPage(page, on);
  // With large text the state goes below the words, which would else break inside a word.
  const large = useWindowDimensions().fontScale >= LARGE_TEXT;
  const { name } = reminderSetupText.rows[page];
  const note =
    page === 'channel' && on === false
      ? reminderSetupText.channelOff
      : reminderSetupText.rows[page].note;
  const spoken = [name, note, on ? reminderSetupText.on : null, error].filter(Boolean).join(', ');
  return (
    <View style={[styles.row, large && styles.stacked]} testID={`setup-row-${page}`}>
      <View accessible accessibilityLabel={spoken} style={!large && styles.words}>
        <Text style={styles.title}>{name}</Text>
        <Text style={styles.note}>{note}</Text>
        {error ? <Text style={styles.note}>{error}</Text> : null}
      </View>
      {on ? (
        // Already in the words' label.
        <Text importantForAccessibility="no" style={styles.on}>
          {reminderSetupText.on}
        </Text>
      ) : null}
      {on === false ? (
        <Press
          face={[styles.pill, large && styles.snug]}
          label={spokenAction(reminderSetupText.turnOn, name)}
          onPress={open}
          testID={`setup-turn-on-${page}`}
        >
          <Text style={styles.pillText}>{reminderSetupText.turnOn}</Text>
        </Press>
      ) : null}
    </View>
  );
}

function Checklist() {
  const { state, checking, reload } = useReminderStatus();
  if (state.status === 'error') {
    return (
      <View style={styles.block}>
        <Text accessibilityLiveRegion="polite" style={styles.message}>
          {reminderSetupText.checkFailed}
        </Text>
        <Button label={commonText.tryAgain} onPress={reload} outline snug testID="setup-retry" />
      </View>
    );
  }
  const status = state.status === 'ready' ? state.value : undefined;
  return (
    <View style={styles.block}>
      {ROWS.map(([page, key]) => {
        const answer = status?.[key];
        return <Row key={page} on={checking && answer ? undefined : answer} page={page} />;
      })}
    </View>
  );
}

/**
 * Sends the test and answers what to say. Setting it succeeds also when Android will not show it,
 * so the phone is asked afresh before an arrival is promised.
 */
async function sendTestReminder(reminders: Services['reminders']): Promise<string> {
  try {
    await withLimit(reminders.sendTest());
  } catch {
    return reminderSetupText.testFailed;
  }
  try {
    const { notifications, channelOn } = await withLimit(reminders.status());
    return notifications && channelOn ? reminderSetupText.testSent : reminderSetupText.channelOff;
  } catch {
    return reminderSetupText.checkFailed;
  }
}

/** What became of the last test. Gone on a return to the app, when it may no longer hold. */
function useTestReminder() {
  const { reminders } = useServices();
  const [message, setMessage] = useState<string | null>(null);
  const latest = useRef(0);
  useEffect(() => {
    const returned = AppState.addEventListener('change', (next) => {
      if (next !== 'active') return;
      latest.current += 1;
      setMessage(null);
    });
    return () => returned.remove();
  }, []);
  const send = async () => {
    const turn = (latest.current += 1);
    setMessage(null);
    const said = await sendTestReminder(reminders);
    if (turn !== latest.current) return;
    setMessage(said);
    AccessibilityInfo.announceForAccessibility(said);
  };
  return { message, send };
}

function TestReminder() {
  const { message, send } = useTestReminder();
  return (
    <View style={styles.block}>
      <Button label={reminderSetupText.sendTest} onPress={send} snug testID="setup-test" />
      {message ? <Text style={styles.message}>{message}</Text> : null}
    </View>
  );
}

export function ReminderSetupSheet() {
  return (
    <SheetFrame title={reminderSetupText.heading}>
      <Checklist />
      <TestReminder />
      <Text style={styles.note}>{reminderSetupText.forceStop}</Text>
    </SheetFrame>
  );
}

const styles = StyleSheet.create({
  block: { gap: 12 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 60,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  stacked: { flexDirection: 'column', alignItems: 'flex-start' },
  /** In the column the face would else take the spare height and hide its word. */
  snug: { flexGrow: 0 },
  words: { flex: 1 },
  title: { ...type.body, color: colors.text },
  note: { ...type.small, color: colors.muted },
  message: { ...type.message, color: colors.text },
  on: { ...type.count, color: colors.text },
  pill: {
    minHeight: 44,
    paddingHorizontal: 12,
    borderWidth: 2,
    borderColor: colors.accent,
    borderRadius: radii.pill,
  },
  pillText: { ...type.pun, color: colors.accent },
});
