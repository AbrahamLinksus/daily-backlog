import { Text, View } from 'react-native';

import { actionText } from './format';
import { LoadedView, Section } from './parts';
import { styles } from './styles';
import { useRecordedActions } from './useProofData';

export function ActionSection() {
  const { state, reload } = useRecordedActions();
  return (
    <Section title="Recorded actions">
      <LoadedView
        state={state}
        name="actions"
        failure="The recorded actions could not be read."
        retry={reload}
      >
        {(entries) =>
          entries.length === 0 ? (
            <Text style={styles.muted} testID="actions-empty">
              Nothing yet. Use a button on a reminder, or a tick on the widget.
            </Text>
          ) : (
            entries.map((entry, index) => {
              const { what, tapped, applied } = actionText(entry);
              const tapLine = tapped ? `Tapped ${tapped}` : 'Tap time unknown';
              return (
                <View
                  key={entries.length - index}
                  accessible
                  accessibilityLabel={`${what}, ${tapLine}, Applied ${applied}`}
                  style={styles.item}
                  testID={`action-${index}`}
                >
                  <Text style={styles.text}>{what}</Text>
                  <Text style={styles.muted}>{tapLine}</Text>
                  <Text style={styles.muted}>Applied {applied}</Text>
                </View>
              );
            })
          )
        }
      </LoadedView>
    </Section>
  );
}
