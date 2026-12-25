/** The next days with how full each is, and "Later" for the calendar. */
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import type { Day } from '../../domain/dates';
import { commonText, longDate, scheduleText, shortDayName } from '../../domain/text';
import { colors, radii, type } from '../theme/tokens';
import { Press } from './Press';

/**
 * The room a column needs grows with the text, so it is the width per unit of text size that
 * counts: at normal size, four columns from 350 dp.
 */
function columnsFor(width: number, fontScale: number): 2 | 3 | 4 {
  const room = width / fontScale;
  if (room >= 350) return 4;
  return room >= 240 ? 3 : 2;
}

interface Props {
  days: { day: Day; count: number }[];
  selected: Day | null;
  /** True while "Later" is the choice. */
  later: boolean;
  onSelect: (day: Day) => void;
  onLater: () => void;
  disabled?: boolean;
}

interface CellProps {
  lines: string[];
  note: string;
  label: string;
  selected: boolean;
  disabled: boolean;
  onPress: () => void;
  testID: string;
}

function Cell({ lines, note, selected, ...press }: CellProps) {
  const ink = selected ? styles.onAccent : styles.plain;
  return (
    <Press
      {...press}
      state={{ selected }}
      style={styles.fill}
      face={[styles.face, selected && styles.selected]}
      ripple={selected ? colors.bg : colors.text}
    >
      {lines.map((line) => (
        <Text key={line} style={[styles.day, ink]}>
          {line}
        </Text>
      ))}
      <Text style={[styles.note, selected && styles.onAccent]}>{note}</Text>
    </Press>
  );
}

export function DayPicker({ days, selected, later, onSelect, onLater, disabled = false }: Props) {
  const window = useWindowDimensions();
  const columns = columnsFor(window.width, window.fontScale);
  const width = { width: `${100 / columns}%` as const };
  return (
    <View style={styles.grid}>
      {days.map(({ day, count }) => (
        <View key={day} style={[styles.cell, width]}>
          <Cell
            lines={[shortDayName(day), String(Number(day.slice(8)))]}
            note={scheduleText.dayLoad(count)}
            label={`${longDate(day)}, ${scheduleText.dayLoad(count)}`}
            selected={selected === day}
            disabled={disabled}
            onPress={() => onSelect(day)}
            testID={`day-${day}`}
          />
        </View>
      ))}
      <View style={[styles.cell, width]}>
        <Cell
          lines={[commonText.later]}
          note={scheduleText.calendar}
          label={`${commonText.later}, ${scheduleText.calendar}`}
          selected={later}
          disabled={disabled}
          onPress={onLater}
          testID="day-later"
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', margin: -4 },
  cell: { padding: 4 },
  fill: { flex: 1 },
  face: {
    minHeight: 84,
    paddingVertical: 8,
    paddingHorizontal: 6,
    borderWidth: 2,
    borderColor: colors.control,
    borderRadius: radii.button,
  },
  selected: { backgroundColor: colors.accent, borderColor: colors.accent },
  day: { ...type.day, textAlign: 'center' },
  note: { ...type.small, color: colors.muted, textAlign: 'center' },
  plain: { color: colors.text },
  onAccent: { color: colors.bg },
});
