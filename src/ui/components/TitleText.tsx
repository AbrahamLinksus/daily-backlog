/** A task's title, with a line that crosses each of its rows once it is done. */
import { useState } from 'react';
import {
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextLayoutEvent,
  type TextStyle,
} from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

import { durations } from '../theme/motion';
import { colors, type } from '../theme/tokens';
import { useProgress } from './useProgress';

/** Where the line runs in a row of text, from its top. */
const STRIKE_AT = 0.55;

/** The first letter is Hebrew, Arabic or another right-to-left script. */
const RIGHT_TO_LEFT =
  /^[^A-Za-z\u00C0-\u024F\u0590-\u08FF]*[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/;

type Lines = TextLayoutEvent['nativeEvent']['lines'];

interface StrikeProps {
  line: Lines[number];
  crossed: SharedValue<number>;
  rightToLeft: boolean;
  bright: boolean;
}

/** Grows from where reading starts. */
function Strike({ line, crossed, rightToLeft, bright }: StrikeProps) {
  const growing = useAnimatedStyle(() => ({ transform: [{ scaleX: crossed.value }] }));
  const place = {
    left: line.x,
    top: line.y + line.height * STRIKE_AT,
    width: line.width,
    transformOrigin: rightToLeft ? 'right center' : 'left center',
  };
  const ink = bright && styles.brightStrike;
  return <Animated.View style={[styles.strike, ink, place, growing]} testID="strike" />;
}

interface Props {
  title: string;
  done: boolean;
  style?: StyleProp<TextStyle>;
  /** Over the character a done title stays white, and so does its line. */
  bright?: boolean;
}

export function TitleText({ title, done, style, bright = false }: Props) {
  const [lines, setLines] = useState<Lines>([]);
  const crossed = useProgress(done, durations.draw);
  const measure = ({ nativeEvent }: TextLayoutEvent) => setLines(nativeEvent.lines);
  return (
    <View>
      <Text
        onTextLayout={measure}
        // Until the rows are measured the plain underline-style strike stands in.
        style={[
          styles.title,
          style,
          done && !bright && styles.done,
          done && !lines.length && styles.plain,
        ]}
      >
        {title}
      </Text>
      {done
        ? lines.map((line, index) => (
            <Strike
              key={index}
              line={line}
              crossed={crossed}
              rightToLeft={RIGHT_TO_LEFT.test(title)}
              bright={bright}
            />
          ))
        : null}
    </View>
  );
}

const styles = StyleSheet.create({
  title: { ...type.body, color: colors.text },
  done: { color: colors.muted },
  plain: { textDecorationLine: 'line-through' },
  strike: { position: 'absolute', height: 2, backgroundColor: colors.muted },
  brightStrike: { backgroundColor: colors.text },
});
