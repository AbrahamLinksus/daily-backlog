/** One state of a pack: its picture and words, then the picture's and the sound's buttons. */
import { useCallback, useRef, useState, type RefObject } from 'react';
import { StyleSheet, Text, View, type HostInstance } from 'react-native';

import type { CharacterState } from '../../../domain/task';
import { characterText } from '../../../domain/text';
import { packText } from '../../../domain/textPacks';
import { useServices } from '../../services';
import { colors, type } from '../../theme/tokens';
import { useSettled } from '../task/useSettled';
import { useStacked } from '../task/useStacked';
import { PackThumb } from './PackThumb';
import { PictureQuestion } from './PictureQuestion';
import { Pill } from './Pill';
import { SoundControls } from './SoundControls';
import { useJob } from './useJob';
import { usePictureChoice } from './usePictureChoice';

interface Props {
  packId: string;
  state: CharacterState;
  /** False for The Crew, which can only be played. */
  editable: boolean;
  reload: () => Promise<void>;
  stopSound: () => void;
}

type HeadingProps = Pick<Props, 'packId' | 'state' | 'editable'> & {
  nameRef: RefObject<HostInstance | null>;
};

function Heading({ packId, state, editable, nameRef }: HeadingProps) {
  const { characters } = useServices();
  const [failed, setFailed] = useState(false);
  const fail = useCallback(() => setFailed(true), []);
  const { name, when } = packText.states[state];
  const borrowed = editable && characters.artFor(packId, state).kind === 'crew';
  return (
    <View style={styles.heading}>
      <View importantForAccessibility="no-hide-descendants">
        <PackThumb onFail={fail} packId={packId} state={state} />
      </View>
      <View style={styles.words}>
        <Text accessible ref={nameRef} style={styles.name}>
          {name}
        </Text>
        <Text style={styles.note}>{borrowed ? packText.usingCrew : when}</Text>
        {failed ? (
          // Six rows can fail at once, so each says which it is.
          <Text
            accessibilityLabel={`${name}, ${characterText.pictureFailed}`}
            accessibilityLiveRegion="polite"
            style={styles.problem}
          >
            {characterText.pictureFailed}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

type ControlsProps = Props & { nameRef: RefObject<HostInstance | null> };

function PictureControls({ packId, state, reload, nameRef }: ControlsProps) {
  const { characters } = useServices();
  const stacked = useStacked();
  const job = useJob();
  const settled = useSettled();
  const choice = usePictureChoice(packId, state, reload, nameRef);
  const { poor, answering, choose, keep, another } = choice;
  const { name } = packText.states[state];
  const art = characters.artFor(packId, state);
  const own = art.kind === 'file';
  const mirror = async () => {
    if (settled()) await job({ call: () => characters.mirror(packId, state), after: reload });
  };
  return (
    <>
      <View style={stacked ? styles.column : styles.row}>
        <Pill
          grow={!stacked}
          label={own ? packText.spoken.changePicture(name) : packText.spoken.addPicture(name)}
          onPress={choose}
          testID={`picture-${state}`}
          text={own ? packText.changePicture : packText.addPicture}
        />
        {art.kind === 'file' ? (
          <Pill
            grow={!stacked}
            label={packText.spoken.mirror(name)}
            onPress={mirror}
            selected={art.mirror}
            testID={`mirror-${state}`}
            text={packText.mirror}
          />
        ) : null}
      </View>
      {poor ? <PictureQuestion {...{ state, poor, answering, keep, another, stacked }} /> : null}
    </>
  );
}

export function StateRow(props: Props) {
  const stacked = useStacked();
  const art = useServices().characters.artFor(props.packId, props.state);
  const nameRef = useRef<HostInstance>(null);
  return (
    <View style={styles.state} testID={`state-${props.state}`}>
      {/* Anew for another picture, so that "couldn't be loaded" does not outlast the file. */}
      <Heading key={art.kind === 'file' ? art.stillUri : art.kind} {...props} nameRef={nameRef} />
      {props.editable ? <PictureControls {...props} nameRef={nameRef} /> : null}
      <SoundControls {...props} stacked={stacked} />
    </View>
  );
}

const styles = StyleSheet.create({
  state: { gap: 8, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.line },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  words: { flex: 1 },
  name: { ...type.body, color: colors.text },
  note: { ...type.small, color: colors.muted },
  problem: { ...type.small, color: colors.danger },
  row: { flexDirection: 'row', gap: 8 },
  column: { gap: 8 },
});
