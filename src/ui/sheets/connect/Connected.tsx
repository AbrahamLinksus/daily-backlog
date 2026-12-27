/** The database in use, what is wrong with its sync, and the three ways to change it. */
import { StyleSheet, Text, View } from 'react-native';

import {
  changeDatabaseText,
  connectScreenText,
  connectText,
  disconnectText,
} from '../../../domain/textSync';
import { Button } from '../../components/Button';
import { Notice } from '../../components/Notice';
import { useSetting } from '../../hooks/useSetting';
import { useSync } from '../../hooks/useSync';
import { useTasks } from '../../hooks/useTasks';
import { colors, type } from '../../theme/tokens';
import { syncWords } from '../settings/syncWords';

interface Props {
  error: string | null;
  busy: boolean;
  onDatabase: () => void | Promise<unknown>;
  onKey: () => void | Promise<unknown>;
  onDisconnect: () => void | Promise<unknown>;
}

/** Nothing while the sync is well: Settings says how old the last one is. */
function SyncProblem() {
  const { state, pending, now, syncing } = useSync();
  if (!state || state.kind === 'ok') return null;
  const { note, bad } = syncWords(state, pending, { syncing, now });
  return note === '' ? null : <Text style={[styles.words, bad && styles.bad]}>{note}</Text>;
}

export function Connected({ error, busy, onDatabase, onKey, onDisconnect }: Props) {
  const name = useSetting('databaseName');
  const count = useTasks().length;
  const buttons = [
    { label: changeDatabaseText.change, onPress: onDatabase, testID: 'connect-change-database' },
    { label: connectScreenText.changeKey, onPress: onKey, testID: 'connect-change-key' },
    { label: disconnectText.action, onPress: onDisconnect, testID: 'connect-disconnect' },
  ];
  return (
    <>
      <View>
        <Text style={styles.summary}>{connectText.connected(count)}</Text>
        {name ? <Text style={styles.name}>{name}</Text> : null}
      </View>
      <SyncProblem />
      {error === null ? null : <Notice message={error} />}
      {buttons.map((button) => (
        <Button busy={busy} key={button.testID} outline snug {...button} />
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  summary: { ...type.miniTitle, color: colors.text },
  name: { ...type.body, color: colors.muted },
  words: { ...type.body, color: colors.text },
  bad: { color: colors.danger },
});
