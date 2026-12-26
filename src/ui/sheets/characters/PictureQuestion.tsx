/** What is wrong with a chosen picture, and Keep it or Choose another (F-6 "Adding a picture"). */
import { Image } from 'expo-image';
import { useEffect, useRef, type RefObject } from 'react';
import { AccessibilityInfo, StyleSheet, Text, View, type HostInstance } from 'react-native';

import type { CharacterState } from '../../../domain/task';
import { packText } from '../../../domain/textPacks';
import { colors, radii, type } from '../../theme/tokens';
import { Pill } from './Pill';
import type { PoorPicture } from './usePictureChoice';

interface Props {
  state: CharacterState;
  poor: PoorPicture;
  /** An answer is being worked through: the question stays where it is, with its buttons busy. */
  answering: boolean;
  keep: () => Promise<void>;
  another: () => Promise<void>;
  stacked: boolean;
}

const focus = (on: HostInstance | null) => {
  if (on) AccessibilityInfo.sendAccessibilityEvent(on, 'focus');
};

/** Once the question has gone, its focused button has too: the screen reader goes to the state. */
export function useFocusBack(asked: boolean, to: RefObject<HostInstance | null>): void {
  const was = useRef(asked);
  useEffect(() => {
    if (was.current && !asked) focus(to.current);
    was.current = asked;
  }, [asked, to]);
}

/** Says the question and puts the screen reader on it. */
function useAsk(words: string) {
  const ref = useRef<HostInstance>(null);
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(words);
    focus(ref.current);
  }, [words]);
  return ref;
}

export function PictureQuestion(props: Props) {
  const { state, poor, answering, keep, another, stacked } = props;
  const { uri, report } = poor;
  const { name } = packText.states[state];
  const problems = [
    ...(report.cutOff ? [packText.cutOff] : []),
    ...(report.seeThrough ? [] : [packText.noSeeThrough]),
  ];
  const words = useAsk(problems.join('. '));
  return (
    <View style={styles.box}>
      <Image
        accessible={false}
        autoplay={false}
        cachePolicy="memory"
        contentFit="contain"
        source={{ uri }}
        style={styles.preview}
        testID="picture-preview"
      />
      <View accessible ref={words}>
        {problems.map((problem) => (
          <Text key={problem} style={styles.words}>
            {problem}
          </Text>
        ))}
      </View>
      <View style={stacked ? styles.column : styles.row}>
        <Pill
          busy={answering}
          grow={!stacked}
          label={packText.spokenChoice.keep(name)}
          onPress={keep}
          testID={`keep-${state}`}
          text={packText.keepPicture}
        />
        <Pill
          busy={answering}
          grow={!stacked}
          label={packText.spokenChoice.another(name)}
          onPress={another}
          testID={`another-${state}`}
          text={packText.chooseAnother}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    gap: 8,
    padding: 10,
    borderWidth: 1,
    borderColor: colors.edge,
    borderRadius: radii.button,
    backgroundColor: colors.bg,
  },
  preview: { width: '100%', height: 120 },
  words: { ...type.body, color: colors.text },
  row: { flexDirection: 'row', gap: 8 },
  column: { gap: 8 },
});
