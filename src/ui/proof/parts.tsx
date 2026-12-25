/** The pieces the four sections share. */
import type { ReactNode } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

import { Button } from '../components/Button';
import { colors } from '../theme/tokens';
import type { Loaded } from '../useLoad';
import { styles } from './styles';
import type { Notice } from './useAction';

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.heading}>
        {title}
      </Text>
      {children}
    </View>
  );
}

interface NoticeProps {
  notice: Notice | null;
  testID: string;
  warningID?: string;
}

/**
 * Good and bad notices are announced alike. The live region stays mounted, because Android may not
 * announce one that appears together with its text.
 */
export function NoticeLine({ notice, testID, warningID }: NoticeProps) {
  return (
    <View accessibilityLiveRegion="polite" style={notice ? null : styles.noNotice}>
      {notice ? (
        <Text style={notice.bad ? styles.error : styles.text} testID={testID}>
          {notice.text}
        </Text>
      ) : null}
      {notice?.warning ? (
        <Text style={styles.error} testID={warningID}>
          {notice.warning}
        </Text>
      ) : null}
    </View>
  );
}

interface LoadedProps<T> {
  state: Loaded<T>;
  /** Names the testIDs: `<name>-loading`, `<name>-error`, `<name>-retry`. */
  name: string;
  failure: string;
  retry: () => unknown;
  children: (value: T) => ReactNode;
}

export function LoadedView<T>({ state, name, failure, retry, children }: LoadedProps<T>) {
  if (state.status === 'ready') return children(state.value);
  if (state.status === 'loading') {
    return (
      <ActivityIndicator
        accessibilityLabel="Loading"
        color={colors.accent}
        testID={`${name}-loading`}
      />
    );
  }
  return (
    <>
      <Text accessibilityRole="alert" style={styles.error} testID={`${name}-error`}>
        {failure}
      </Text>
      <Button label="Try again" testID={`${name}-retry`} outline onPress={() => void retry()} />
    </>
  );
}
