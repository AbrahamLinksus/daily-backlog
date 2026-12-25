import { Text, View } from 'react-native';

import { momentText } from './format';
import { LoadedView, Section } from './parts';
import { styles } from './styles';
import { useProblems } from './useProofData';

export function ProblemSection() {
  const { state, reload } = useProblems();
  return (
    <Section title="Recent problems">
      <LoadedView
        state={state}
        name="problems"
        failure="The recent problems could not be read."
        retry={reload}
      >
        {(events) =>
          events.length === 0 ? (
            <Text style={styles.muted} testID="problems-empty">
              None
            </Text>
          ) : (
            events.map(({ at, code }, index) => (
              <View
                key={events.length - index}
                accessible
                accessibilityLabel={`${code}, ${momentText(at)}`}
                style={styles.item}
                testID={`problem-${index}`}
              >
                <Text style={styles.text}>{code}</Text>
                <Text style={styles.muted}>{momentText(at)}</Text>
              </View>
            ))
          )
        }
      </LoadedView>
    </Section>
  );
}
