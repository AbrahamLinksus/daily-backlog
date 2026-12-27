/**
 * Takes the taps on a message over a sheet where only the backdrop is under it: beside a short sheet
 * such a tap would close the sheet. It lies under the sheets, so that their own controls still work.
 */
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { TOAST_SIZE, TOAST_TOP_GAP } from '../components/Toast';
import type { ToastState } from '../nav/useToastState';

/** The height of the message now shown, or null: for the guard, and for the toast to report it. */
export function useToastHeight({ id, message }: ToastState) {
  const [drawn, setDrawn] = useState<{ id: number; height: number }>();
  const height = message !== null && drawn?.id === id ? drawn.height : null;
  return { height, measured: (next: number) => setDrawn({ id, height: next }) };
}

export function ToastGuard({ above, height }: { above: number; height: number | null }) {
  if (height === null) return null;
  return (
    <View
      // Without it Android drops a view that draws nothing, and the tap goes through.
      collapsable={false}
      importantForAccessibility="no"
      // Takes the tap and does nothing with it.
      onStartShouldSetResponder={() => true}
      style={[styles.guard, { top: above + TOAST_TOP_GAP, height }]}
      testID="toast-guard"
    />
  );
}

const styles = StyleSheet.create({
  guard: { position: 'absolute', alignSelf: 'center', ...TOAST_SIZE },
});
