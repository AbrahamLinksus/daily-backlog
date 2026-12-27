/** Notion: how the sync stands, Sync now, the way to connect and the open question (US-02, F-8). */
import { StyleSheet, Text, View } from 'react-native';

import { spokenAction } from '../../../domain/text';
import { connectText, syncText } from '../../../domain/textSync';
import { Press } from '../../components/Press';
import { SyncNotice } from '../../components/SyncNotice';
import { useEmptyQuestion } from '../../hooks/useEmptyQuestion';
import { useSync } from '../../hooks/useSync';
import { useNav } from '../../nav/NavContext';
import { colors, radii, type } from '../../theme/tokens';
import { SettingRow } from './SettingRow';
import { syncWords } from './syncWords';

function useActions(connected: boolean | undefined, syncing: boolean, syncNow: () => unknown) {
  const nav = useNav();
  // Over Settings, so that closing it comes back here.
  const connect = () => nav.open({ k: 'connect' });
  if (connected === undefined) return { connect };
  const main = connected
    ? {
        text: syncText.syncNow,
        label: spokenAction(syncText.syncNow, syncText.name),
        onPress: async () => void (await syncNow()),
        busy: syncing,
        testID: 'settings-sync',
      }
    : {
        text: connectText.heading,
        label: connectText.heading,
        onPress: connect,
        testID: 'settings-connect',
      };
  return { connect, main };
}

export function NotionRow() {
  const { state, pending, now, syncing, syncNow } = useSync();
  const question = useEmptyQuestion();
  const connected = state && state.kind !== 'not_connected';
  const { connect, main } = useActions(connected, syncing, syncNow);
  const words = syncWords(state, pending, { syncing, now });
  return (
    <View style={styles.block}>
      <SettingRow
        action={main}
        note={words.note}
        noteBad={words.bad}
        noteQuiet={words.quiet}
        status={words.status}
        title={syncText.name}
      />
      {connected ? (
        <Press face={styles.link} onPress={connect} style={styles.start} testID="settings-connect">
          <Text style={styles.linkText}>{connectText.changeConnection}</Text>
        </Press>
      ) : null}
      {/* Keyed by its words: new ones take no tap at once. */}
      {question ? <SyncNotice key={question.message} {...question} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: 12 },
  start: { alignSelf: 'flex-start' },
  link: { paddingVertical: 8, borderRadius: radii.button },
  linkText: { ...type.count, color: colors.accent, textDecorationLine: 'underline' },
});
