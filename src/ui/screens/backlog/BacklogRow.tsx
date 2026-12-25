/**
 * One backlog task with its four pun buttons. The list is virtualised, so each row draws its own
 * slice of the raised card.
 */
import { memo } from 'react';
import { StyleSheet, View } from 'react-native';

import { taskMetaText } from '../../../domain/text';
import { PunButton } from '../../components/PunButton';
import { TaskRow, type MetaPart } from '../../components/TaskRow';
import { colors, radii, shadows } from '../../theme/tokens';
import type { RowWords } from './rowWords';
import type { RowActions } from './useRowActions';

/**
 * Slices that only touch can leave a hairline of page between them. So each but the first lies over
 * the one above by this much, and each but the last has as much spare room at its foot.
 */
const SEAM = 1;

interface Props extends RowWords {
  /** Finished, and about to leave. */
  done: boolean;
  fresh: boolean;
  first: boolean;
  last: boolean;
  gutter: number;
  actions: RowActions;
}

function metaOf({ due, dueHot, reminder, fromChat }: Props): MetaPart[] {
  const parts: MetaPart[] = [];
  if (due) parts.push({ text: due, hot: dueHot });
  if (reminder) parts.push({ text: reminder });
  if (fromChat) parts.push({ text: taskMetaText.fromChat });
  return parts;
}

function punButtons(props: Props) {
  const { id, title, done, actions } = props;
  const all = [
    ['done', props.donePun, props.doneAction, () => actions.setDone(id, true)],
    ['snooze', props.snoozePun, props.snoozeAction, () => actions.snooze(id)],
    ['tomorrow', props.tomorrowPun, props.tomorrowAction, () => actions.toTomorrow(id)],
    ['pick', props.pickPun, props.pickAction, () => actions.pickDay(id)],
  ] as const;
  return all.map(([kind, pun, action, onPress]) => (
    <PunButton
      key={kind}
      action={action}
      disabled={done}
      onPress={onPress}
      pun={pun}
      testID={`backlog-${kind}-${id}`}
      title={title}
    />
  ));
}

function Row(props: Props) {
  const { id, title, done, first, last, fresh, gutter, actions } = props;
  return (
    <View
      testID="backlog-slice"
      style={[
        styles.slice,
        { marginHorizontal: gutter },
        first && styles.first,
        last && styles.last,
      ]}
    >
      <TaskRow
        done={done}
        first={first}
        fresh={fresh}
        meta={metaOf(props)}
        onOpen={() => actions.open(id)}
        onToggle={() => actions.setDone(id, !done)}
        testID={`backlog-${id}`}
        title={title}
      >
        {/* A list and not one element, so that each button takes its own cell. */}
        {punButtons(props)}
      </TaskRow>
    </View>
  );
}

export const BacklogRow = memo(Row);

const styles = StyleSheet.create({
  slice: {
    paddingHorizontal: 18,
    backgroundColor: colors.card,
    borderColor: colors.edge,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    marginTop: -SEAM,
    paddingBottom: SEAM,
  },
  first: {
    marginTop: 0,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopLeftRadius: radii.card,
    borderTopRightRadius: radii.card,
  },
  last: {
    paddingBottom: 20,
    borderBottomWidth: 1,
    borderBottomLeftRadius: radii.card,
    borderBottomRightRadius: radii.card,
    boxShadow: shadows.cardEnd,
  },
});
