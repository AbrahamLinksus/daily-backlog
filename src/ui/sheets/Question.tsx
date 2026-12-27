/** A question with two answers, the safe one first, as Delete and Discard ask it (prototype). */
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '../components/Button';
import { Press } from '../components/Press';
import { colors, radii, type } from '../theme/tokens';
import { SheetFrame } from './SheetFrame';
import { useStacked } from './task/useStacked';

interface Answer {
  label: string;
  testID: string;
  onPress: () => void | Promise<unknown>;
}

interface AnswersProps {
  safe: Answer;
  /** The one that loses something, in the danger colour. */
  risky: Answer;
  /** Holds both answers back while the question's work runs. */
  busy?: boolean;
  /** Of the two buttons together. */
  testID: string;
}

interface Props extends AnswersProps {
  title: string;
  body?: string;
}

/** The two buttons of a question: side by side, or one above the other. */
export function Answers({ safe, risky, busy = false, testID }: AnswersProps) {
  const stacked = useStacked();
  const cell = !stacked && styles.half;
  return (
    <View style={stacked ? styles.column : styles.row} testID={testID}>
      <View style={cell}>
        <Button
          busy={busy}
          label={safe.label}
          onPress={safe.onPress}
          outline
          snug={stacked}
          testID={safe.testID}
        />
      </View>
      <View style={cell}>
        <Press
          busy={busy}
          face={[styles.risky, stacked && styles.snug]}
          onPress={risky.onPress}
          ripple={colors.bg}
          {...(stacked ? {} : { style: styles.fill })}
          testID={risky.testID}
        >
          <Text style={styles.riskyText}>{risky.label}</Text>
        </Press>
      </View>
    </View>
  );
}

export function Question({ title, body, ...answers }: Props) {
  return (
    <SheetFrame close={false} title={title}>
      {body === undefined ? null : <Text style={styles.body}>{body}</Text>}
      <Answers {...answers} />
    </SheetFrame>
  );
}

const styles = StyleSheet.create({
  body: { ...type.body, color: colors.text },
  row: { flexDirection: 'row', gap: 10 },
  column: { gap: 10 },
  half: { flex: 1 },
  /** Side by side, both buttons are as tall as the taller one. */
  fill: { flexGrow: 1 },
  snug: { flexGrow: 0 },
  risky: {
    minHeight: 52,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: radii.button,
    backgroundColor: colors.danger,
  },
  riskyText: { ...type.button, color: colors.bg, textAlign: 'center' },
});
