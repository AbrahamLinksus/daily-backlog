/** Add sound, or Play, Replace and Remove; Play only for The Crew (US-29, F-12 step 6). */
import { StyleSheet, View } from 'react-native';

import { SoundRejectedError } from '../../../domain/errors';
import { saveFailedText, soundProblemText } from '../../../domain/text';
import type { CharacterState } from '../../../domain/task';
import { packText } from '../../../domain/textPacks';
import { useServices } from '../../services';
import { useSettled } from '../task/useSettled';
import { Pill } from './Pill';
import { useJob, usePick } from './useJob';

interface Props {
  packId: string;
  state: CharacterState;
  editable: boolean;
  reload: () => Promise<void>;
  stopSound: () => void;
  stacked: boolean;
}

const soundProblem = (error: unknown) =>
  error instanceof SoundRejectedError ? soundProblemText[error.problem] : saveFailedText;

function useSound({ packId, state, reload, stopSound }: Props) {
  const { characters, pickers } = useServices();
  const job = useJob();
  const pick = usePick();
  const settled = useSettled();

  /** Add and Replace. */
  const set = async () => {
    const uri = await pick(() => pickers.pickSound(), soundProblemText.not_audio);
    if (!uri) return;
    stopSound();
    await job({
      call: () => characters.setSound(packId, state, uri),
      failed: soundProblem,
      after: reload,
    });
  };
  const play = async () => {
    if (!settled()) return;
    await job({
      call: () => characters.playSound(packId, state),
      done: ({ muted }) => (muted ? packText.silent : null),
      failed: () => soundProblemText.not_audio,
    });
  };
  const remove = async () => {
    if (!settled()) return;
    stopSound();
    await job({ call: () => characters.removeSound(packId, state), after: reload });
  };
  return { set, play, remove };
}

export function SoundControls(props: Props) {
  const { packId, state, editable, stacked } = props;
  const { characters } = useServices();
  const { set, play, remove } = useSound(props);
  const { name } = packText.states[state];
  const has = characters.soundFor(packId, state) !== null;
  const grow = !stacked;
  return (
    <View style={stacked ? styles.column : styles.row}>
      {has ? (
        <Pill
          grow={grow}
          key="play"
          label={packText.spoken.play(name)}
          onPress={play}
          testID={`sound-play-${state}`}
          text={packText.play}
        />
      ) : null}
      {editable ? (
        <Pill
          grow={grow}
          key="set"
          label={has ? packText.spoken.replace(name) : packText.spoken.addSound(name)}
          onPress={set}
          testID={`sound-${has ? 'replace' : 'add'}-${state}`}
          text={has ? packText.replace : packText.addSound}
        />
      ) : null}
      {editable && has ? (
        <Pill
          grow={grow}
          key="remove"
          label={packText.spoken.remove(name)}
          onPress={remove}
          testID={`sound-remove-${state}`}
          text={packText.remove}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8 },
  column: { gap: 8 },
});
