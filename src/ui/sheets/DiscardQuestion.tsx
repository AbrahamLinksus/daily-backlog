/** "Discard what you typed?", in place of the sheet that holds the text (D-59). */
import { useEffect } from 'react';
import { Keyboard } from 'react-native';

import { discardText } from '../../domain/text';
import { IGNORED } from '../components/useOnce';
import { Question } from './Question';
import { SheetCard } from './SheetCard';
import { useSettled } from './task/useSettled';

interface Props {
  onKeep: () => void;
  onDiscard: () => void;
}

function Ask({ onKeep, onDiscard }: Props) {
  // The second tap of the one that asked must not answer.
  const settled = useSettled();
  // The keyboard would cover the answers.
  useEffect(() => Keyboard.dismiss(), []);
  // `IGNORED` keeps the button ready, so that the next tap counts.
  const answer = (act: () => void) => () => (settled() ? act() : IGNORED);
  return (
    <Question
      risky={{ label: discardText.discard, onPress: answer(onDiscard), testID: 'discard-confirm' }}
      safe={{ label: discardText.keep, onPress: answer(onKeep), testID: 'discard-keep' }}
      testID="discard-choices"
      title={discardText.title}
    />
  );
}

export function DiscardQuestion(props: Props) {
  return (
    <SheetCard hidden={false}>
      <Ask {...props} />
    </SheetCard>
  );
}
