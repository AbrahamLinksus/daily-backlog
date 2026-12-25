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
import { SheetCard } from './SheetCard';
import { SheetOnTop, SheetUnsaved } from './SheetContext';
import { SheetContent } from './SheetContent';

interface Props {
  state: NavState;
  dispatch: Dispatch<NavAction>;
  toast: ToastState;
}

type LayerProps = Omit<Props, 'toast'> & { entry: Entry; onTop: boolean };

function Layer({ state, dispatch, entry, onTop }: LayerProps) {
  const nav = useMemo(() => navFor(state, dispatch, entry.key), [state, dispatch, entry.key]);
  const unsaved = useCallback(
    (value: boolean) => dispatch({ type: 'unsaved', key: entry.key, unsaved: value }),
    [dispatch, entry.key],
  );
  return (
    <NavContext.Provider value={nav}>
      <SheetOnTop.Provider value={onTop}>
        <SheetUnsaved.Provider value={unsaved}>
          <SheetCard hidden={!onTop}>
            <SheetContent sheet={entry.sheet} />
          </SheetCard>
        </SheetUnsaved.Provider>
      </SheetOnTop.Provider>
    </NavContext.Provider>
  );
}

/** A tap beside the sheet closes it. A screen reader uses the sheet's Close instead. */
function Backdrop({ top, onPress }: { top: number | undefined; onPress: () => void }) {
  // The second tap of a double tap must not close the sheet that the first one brought up.
  const ready = useRef(false);
  useEffect(() => {
    ready.current = false;
    const timer = setTimeout(() => (ready.current = true), DOUBLE_TAP_MS);
    return () => clearTimeout(timer);
  }, [top]);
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
  const close = () => dispatch({ type: 'close' });
  return (
    <Modal
      animationType={reduced ? 'none' : 'fade'}
      navigationBarTranslucent
      onRequestClose={close}
      statusBarTranslucent
      transparent
      visible={top !== undefined}
    >
      <KeyboardAvoidingView behavior="padding" style={styles.fill}>
        <Backdrop onPress={close} top={top?.key} />
        {/* The keyboard makes room by padding, which a toast placed from the bottom ignores. */}
        <View pointerEvents="box-none" style={styles.fill} testID="sheet-room">
          <View pointerEvents="box-none" style={[styles.place, { paddingTop: insets.top }]}>
            {state.sheets.map((entry) => (
              <Layer
                dispatch={dispatch}
                entry={entry}
                key={entry.key}
                onTop={entry === top}
                state={state}
              />
            ))}
          </View>
          <ToastSlot above={insets.bottom} toast={toast} />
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
