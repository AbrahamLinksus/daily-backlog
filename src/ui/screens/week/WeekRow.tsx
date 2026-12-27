/** One planned task: its title, and under it the date in "Later", the time and the deadline. */
import { memo } from 'react';
import { StyleSheet, Text } from 'react-native';

import { taskMetaText } from '../../../domain/text';
import { Press } from '../../components/Press';
import { TitleText } from '../../components/TitleText';
import { colors, radii, type } from '../../theme/tokens';
import type { RowWords } from './rowWords';
import { WeekSlice } from './WeekSlice';

interface Props extends RowWords {
  gutter: number;
  endsDay: boolean;
  last: boolean;
  onOpen: (id: string) => void;
}

function partsOf({ date, time, due, dueHot }: RowWords) {
  const parts: { text: string; hot: boolean }[] = [];
  if (date) parts.push({ text: date, hot: false });
  if (time) parts.push({ text: time, hot: false });
  if (due) parts.push({ text: due, hot: dueHot });
  return parts;
}

function Row(props: Props) {
  const { id, title, done, doneWord, gutter, endsDay, last, onOpen } = props;
  const parts = partsOf(props);
  const spoken = [title, ...parts.map((part) => part.text), ...(doneWord ? [doneWord] : [])];
  return (
    <WeekSlice endsDay={endsDay} gutter={gutter} last={last}>
      <Press
        // The rows of a day touch each other.
        flush
        face={styles.face}
        label={spoken.join(', ')}
        onPress={() => onOpen(id)}
        style={styles.button}
        testID={`week-${id}`}
      >
        <TitleText done={done} title={title} />
        {parts.length ? (
          <Text style={styles.meta}>
            {parts.map((part, index) => (
              <Text key={part.text} style={part.hot && styles.hot}>
                {index > 0 ? taskMetaText.separator : ''}
                {part.text}
              </Text>
            ))}
          </Text>
        ) : null}
      </Press>
    </WeekSlice>
  );
}

export const WeekRow = memo(Row);

const styles = StyleSheet.create({
  button: { marginStart: -6 },
  face: {
    alignItems: 'stretch',
    paddingVertical: 8,
    paddingHorizontal: 6,
    borderRadius: radii.row,
  },
  meta: { ...type.small, color: colors.muted },
  hot: { color: colors.accent },
});
