/** All sheets, in one Modal (LLD §9.1). Those under the top one stay, so they keep what was typed. */
import { useCallback, useEffect, useMemo, useRef, type Dispatch } from 'react';
import { KeyboardAvoidingView, Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DOUBLE_TAP_MS } from '../components/useOnce';
import { useLiveReducedMotion } from '../hooks/useLiveReducedMotion';
import { NavContext } from '../nav/NavContext';
import type { Entry, NavAction, NavState } from '../nav/navReducer';
import { ToastSlot } from '../nav/ToastSlot';
import { navFor } from '../nav/useNavigation';
import type { ToastState } from '../nav/useToastState';
import { colors } from '../theme/tokens';
import { DiscardQuestion } from './DiscardQuestion';
import { SheetCard } from './SheetCard';
import { SheetLeave, SheetOnTop, SheetSaving, SheetUnsaved } from './SheetContext';
import { SheetContent } from './SheetContent';
import { ToastGuard, useToastHeight } from './ToastGuard';
import { useJustAnswered } from './useJustAnswered';

interface Props {
  state: NavState;
  dispatch: Dispatch<NavAction>;
  toast: ToastState;
}

type LayerProps = Omit<Props, 'toast'> & { entry: Entry; onTop: boolean; still: boolean };

function Layer({ state, dispatch, entry, onTop, still }: LayerProps) {
  const nav = useMemo(() => navFor(state, dispatch, entry.key), [state, dispatch, entry.key]);
  const unsaved = useCallback(
    (value: boolean) => dispatch({ type: 'unsaved', key: entry.key, unsaved: value }),
    [dispatch, entry.key],
  );
  const saving = useCallback(
    (value: boolean) => dispatch({ type: 'saving', key: entry.key, saving: value }),
    [dispatch, entry.key],
  );
  const leave = useCallback(
    () => dispatch({ type: 'leave', key: entry.key }),
    [dispatch, entry.key],
  );
  return (
    <NavContext.Provider value={nav}>
      <SheetOnTop.Provider value={onTop}>
        <SheetUnsaved.Provider value={unsaved}>
          <SheetSaving.Provider value={saving}>
            <SheetLeave.Provider value={leave}>
              <SheetCard hidden={!onTop} still={still}>
                <SheetContent sheet={entry.sheet} />
              </SheetCard>
            </SheetLeave.Provider>
          </SheetSaving.Provider>
        </SheetUnsaved.Provider>
      </SheetOnTop.Provider>
    </NavContext.Provider>
  );
}

/** A tap beside the sheet leaves it. A screen reader uses the sheet's Close instead. */
function Backdrop({ shown, onPress }: { shown: string; onPress: () => void }) {
  // The second tap of a double tap must not close the sheet that the first one brought up.
  const ready = useRef(false);
  useEffect(() => {
    ready.current = false;
    const timer = setTimeout(() => (ready.current = true), DOUBLE_TAP_MS);
    return () => clearTimeout(timer);
  }, [shown]);
  return (
    <Pressable
      accessible={false}
      focusable={false}
      importantForAccessibility="no"
      onPress={() => ready.current && onPress()}
      style={styles.backdrop}
      testID="backdrop"
    />
  );
}

export function SheetHost({ state, dispatch, toast }: Props) {
  const insets = useSafeAreaInsets();
  const reduced = useLiveReducedMotion();
  const top = state.sheets.at(-1);
  const asking = state.asking !== undefined;
  const still = useJustAnswered(asking);
  const message = useToastHeight(toast);
  // A phone on its side can have the system's buttons or a cutout at the left and right.
  const place = { paddingTop: insets.top, paddingLeft: insets.left, paddingRight: insets.right };
  const leave = () => dispatch({ type: 'leave' });
  return (
    <Modal
      animationType={reduced ? 'none' : 'fade'}
      navigationBarTranslucent
      onRequestClose={leave}
      statusBarTranslucent
      transparent
      visible={top !== undefined}
    >
      <KeyboardAvoidingView behavior="padding" style={styles.fill}>
        <Backdrop onPress={leave} shown={`${top?.key} ${asking}`} />
        {/* The keyboard makes room by padding, which the sheets keep to. */}
        <View pointerEvents="box-none" style={styles.fill} testID="sheet-room">
          <ToastGuard above={insets.top} height={message.height} />
          <View pointerEvents="box-none" style={[styles.place, place]} testID="sheet-place">
            {state.sheets.map((entry) => (
              <Layer
                dispatch={dispatch}
                entry={entry}
                key={entry.key}
                onTop={entry === top && !asking}
                state={state}
                still={still}
              />
            ))}
            {asking ? (
              <DiscardQuestion onDiscard={() => dispatch({ type: 'discard' })} onKeep={leave} />
            ) : null}
          </View>
          <ToastSlot above={insets.top} atTop onHeight={message.measured} toast={toast} />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: colors.page,
    opacity: 0.65,
  },
  place: { flex: 1, justifyContent: 'flex-end', alignItems: 'center' },
});
