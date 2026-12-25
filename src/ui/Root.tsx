import { useCallback } from 'react';
import { ActivityIndicator, I18nManager, StatusBar, StyleSheet, Text } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { APP_NAME, startFailedText, startingText } from '../domain/text';
import { Button } from './components/Button';
import { taskFeed } from './hooks/taskFeed';
import { useIncomingLink, type IncomingLink } from './hooks/useIncomingLink';
import { Shell } from './nav/Shell';
import { ContainerContext, type Services } from './services';
import { colors, type } from './theme/tokens';
import { useLoad, type Loaded } from './useLoad';

// Left stays left on a phone in a right-to-left language: the switch, tick and ripple are placed so.
I18nManager.swapLeftAndRightInRTL(false);

/** `open` must be the same function on every render, as `getContainer` is. */
export function Root({ open }: { open: () => Promise<Services> }) {
  const openWithTasks = useCallback(async () => {
    const services = await open();
    // Read before the first screen, so that none starts empty and then fills.
    await taskFeed(services.store).load();
    return services;
  }, [open]);
  const { state, reload } = useLoad(openWithTasks);
  // Heard from the start, so that a link opened while the app starts is not lost.
  const link = useIncomingLink();
  return (
    <SafeAreaProvider>
      <StatusBar barStyle="light-content" />
      <Content link={link} retry={() => void reload()} state={state} />
    </SafeAreaProvider>
  );
}

interface ContentProps {
  state: Loaded<Services>;
  link: IncomingLink | null;
  retry: () => void;
}

function Content({ state, link, retry }: ContentProps) {
  if (state.status === 'ready') {
    return (
      <ContainerContext.Provider value={state.value}>
        {/* Today draws under the status bar and insets itself. */}
        <SafeAreaView edges={['left', 'right']} style={styles.screen}>
          <Shell link={link} />
        </SafeAreaView>
      </ContainerContext.Provider>
    );
  }
  return (
    <SafeAreaView style={[styles.screen, styles.centre]}>
      <Text accessibilityRole="header" style={styles.title}>
        {APP_NAME}
      </Text>
      {state.status === 'loading' ? (
        <ActivityIndicator
          accessibilityLabel={startingText}
          color={colors.accent}
          testID="starting"
        />
      ) : (
        <>
          <Text accessibilityRole="alert" style={styles.error}>
            {startFailedText}
          </Text>
          <Button label="Try again" testID="start-retry" onPress={retry} snug />
        </>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.page },
  centre: { alignItems: 'center', justifyContent: 'center', gap: 16, padding: 20 },
  title: { ...type.title, color: colors.text },
  error: { ...type.body, color: colors.danger, textAlign: 'center' },
});
