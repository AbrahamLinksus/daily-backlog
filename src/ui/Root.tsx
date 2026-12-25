import { ActivityIndicator, StatusBar, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { APP_NAME, startFailedText } from '../domain/text';
import { Button } from './components/Button';
import { ProofScreen } from './proof/ProofScreen';
import { ContainerContext, type Services } from './services';
import { colors } from './theme/tokens';
import { useLoad, type Loaded } from './useLoad';

/** `open` must be the same function on every render, as `getContainer` is. */
export function Root({ open }: { open: () => Promise<Services> }) {
  const { state, reload } = useLoad(open);
  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.screen}>
        <StatusBar barStyle="light-content" />
        <Content state={state} retry={() => void reload()} />
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

function Content({ state, retry }: { state: Loaded<Services>; retry: () => void }) {
  if (state.status === 'ready') {
    return (
      <ContainerContext.Provider value={state.value}>
        <ProofScreen />
      </ContainerContext.Provider>
    );
  }
  return (
    <View style={styles.centre}>
      <Text accessibilityRole="header" style={styles.title}>
        {APP_NAME}
      </Text>
      {state.status === 'loading' ? (
        <ActivityIndicator accessibilityLabel="Starting" color={colors.accent} testID="starting" />
      ) : (
        <>
          <Text accessibilityRole="alert" style={styles.error}>
            {startFailedText}
          </Text>
          <Button label="Try again" testID="start-retry" onPress={retry} />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.page },
  centre: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 20 },
  title: { color: colors.text, fontSize: 26, fontWeight: '800' },
  error: { color: colors.danger, fontSize: 16, textAlign: 'center' },
});
