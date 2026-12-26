/** The chosen pack: its name, the six states, Save pack as a file and Delete pack (F-12). */
import { StyleSheet, Text, View } from 'react-native';

import { CREW_PACK_ID, PACK_NAME_LIMIT, type PackSummary } from '../../../domain/packs';
import { packText } from '../../../domain/textPacks';
import { TextField } from '../../components/TextField';
import { colors, type } from '../../theme/tokens';
import { PackActions } from './PackActions';
import { StateRow } from './StateRow';
import { STATES } from './states';
import { useName } from './useName';

interface Props {
  pack: PackSummary;
  reload: () => Promise<void>;
  stopSound: () => void;
}

/** The six rows. */
function States({ pack, ...rest }: Props) {
  return (
    <View style={styles.states}>
      {STATES.map((state) => (
        <StateRow
          editable={pack.id !== CREW_PACK_ID}
          key={state}
          packId={pack.id}
          state={state}
          {...rest}
        />
      ))}
    </View>
  );
}

function OwnPack(props: Props) {
  const { value, change, commit } = useName(props.pack, props.reload);
  return (
    <>
      <TextField
        label={packText.nameField}
        maxLength={PACK_NAME_LIMIT}
        onChangeText={change}
        onEndEditing={commit}
        testID="pack-name"
        value={value}
      />
      <States {...props} />
      <PackActions commitName={commit} pack={props.pack} />
    </>
  );
}

export function PackEditor(props: Props) {
  if (props.pack.id !== CREW_PACK_ID) return <OwnPack {...props} />;
  return (
    <>
      <Text style={styles.note}>{packText.crewNote}</Text>
      <States {...props} />
    </>
  );
}

const styles = StyleSheet.create({
  note: { ...type.body, color: colors.muted },
  states: { gap: 16 },
});
