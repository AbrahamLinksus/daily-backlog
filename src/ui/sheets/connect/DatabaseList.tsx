/** The databases the key can see, one button each. */
import { StyleSheet, Text } from 'react-native';

import { connectScreenText, connectText, disconnectText } from '../../../domain/textSync';
import { Button } from '../../components/Button';
import { Notice } from '../../components/Notice';
import type { Database } from '../../services';
import { colors, type } from '../../theme/tokens';
import type { Failure } from './words';

interface Props {
  found: Database[];
  /** The id of the one being chosen; null while none is. */
  busy: string | null;
  error: Failure | null;
  onPick: (database: Database) => void | Promise<unknown>;
  onOtherKey: () => void | Promise<unknown>;
  onDisconnect: () => void | Promise<unknown>;
}

/** Each database's button text; those of one name are numbered. */
function labelsOf(found: Database[]) {
  return found.map((database) => {
    const alike = found.filter(({ name }) => name === database.name);
    const label =
      alike.length === 1
        ? database.name
        : connectScreenText.nth(database.name, alike.indexOf(database) + 1, alike.length);
    return { database, label, shared: alike.length > 1 };
  });
}

export function DatabaseList(props: Props) {
  const { found, busy, error, onPick, onOtherKey, onDisconnect } = props;
  const rows = labelsOf(found);
  const shared = [...new Set(rows.filter((row) => row.shared).map((row) => row.database.name))];
  return (
    <>
      <Text style={styles.words}>{connectText.pickDatabase}</Text>
      {shared.map((name) => (
        <Text key={name} style={styles.words}>
          {connectScreenText.sameName(name)}
        </Text>
      ))}
      {rows.map(({ database, label }, place) => (
        <Button
          busy={busy !== null}
          key={database.id}
          label={label}
          onPress={() => onPick(database)}
          outline
          snug
          testID={`connect-database-${place}`}
        />
      ))}
      {busy === null ? null : <Text style={styles.words}>{connectText.connecting}</Text>}
      {error === null ? null : <Notice message={error.text} />}
      <Button
        busy={busy !== null}
        label={connectScreenText.changeKey}
        onPress={onOtherKey}
        outline
        snug
        testID="connect-other-key"
      />
      {error?.stuck ? (
        <Button
          busy={busy !== null}
          label={disconnectText.action}
          onPress={onDisconnect}
          outline
          snug
          testID="connect-disconnect"
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({ words: { ...type.body, color: colors.text } });
