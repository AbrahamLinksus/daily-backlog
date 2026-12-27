/** What is wrong with a chosen picture, and Keep it or Choose another (F-6 "Adding a picture"). */
import { Image } from 'expo-image';
import { useContext, useEffect, useRef } from 'react';
import { AccessibilityInfo, StyleSheet, Text, View, type HostInstance } from 'react-native';

import type { CharacterState } from '../../../domain/task';
import { packText } from '../../../domain/textPacks';
import { colors, radii, type } from '../../theme/tokens';
import { SheetReveal } from '../SheetContext';
import { Pill } from './Pill';
import { focusOn } from './useFocusBack';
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

/** Says the question and puts the screen reader on it, anew for each one, same words or not. */
function useAsk(words: string, asked: PoorPicture) {
  const ref = useRef<HostInstance>(null);
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(words);
    focusOn(ref.current);
  }, [words, asked]);
  return ref;
}

/**
 * Scrolls the sheet to each new question once: it can open below the screen's edge. Never for a
 * later change of layout, which would pull the sheet back while the owner scrolls.
 */
function useInView(asked: PoorPicture) {
  const reveal = useContext(SheetReveal);
  const ref = useRef<HostInstance>(null);
  useEffect(() => {
    if (ref.current) reveal(ref.current);
  }, [reveal, asked]);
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
  const words = useAsk(problems.join('. '), poor);
  const box = useInView(poor);
  return (
    <View ref={box} style={styles.box} testID="picture-question">
      <Image
        accessible={false}
        autoplay={false}
        cachePolicy="memory"
        contentFit="contain"
        source={{ uri }}
        style={styles.preview}
        testID="picture-preview"
      />
      <View accessible ref={words} testID="picture-problems">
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
