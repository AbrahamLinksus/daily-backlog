/** The app once started: tabs, sheets and the toast. */
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { IncomingLink } from '../hooks/useIncomingLink';
import { useLayout } from '../hooks/useLayout';
import { SheetHost } from '../sheets/SheetHost';
import { NavContext } from './NavContext';
import { Panels } from './Panels';
import { AddButton, TabBar } from './TabBar';
import { ToastContext } from './ToastContext';
import { ToastSlot } from './ToastSlot';
import { useNavigation } from './useNavigation';
import { useToastState } from './useToastState';

export function Shell({ link }: { link: IncomingLink | null }) {
  const { wide, gutter } = useLayout();
  const insets = useSafeAreaInsets();
  const { state, dispatch, nav } = useNavigation(link);
  const { toast, show } = useToastState();
  const [barHeight, setBarHeight] = useState(0);
  const covered = state.sheets.length > 0;
  const add = () => nav.open({ k: 'add' });

  return (
    <ToastContext.Provider value={show}>
      <NavContext.Provider value={nav}>
        {/* A screen reader reads only the sheet while one is open. */}
        <View
          importantForAccessibility={covered ? 'no-hide-descendants' : 'auto'}
          style={styles.fill}
          testID="page"
        >
          <Panels tab={state.tab} wide={wide} />
          {wide ? (
            <View style={[styles.plus, { marginBottom: insets.bottom }]}>
              <AddButton onPress={add} />
            </View>
          ) : (
            <TabBar
              onAdd={add}
              onLayout={(event) => setBarHeight(event.nativeEvent.layout.height)}
              onTab={nav.go}
              safeBottom={insets.bottom}
              side={gutter}
              tab={state.tab}
            />
          )}
        </View>
        {covered ? null : <ToastSlot above={wide ? insets.bottom : barHeight} toast={toast} />}
        <SheetHost dispatch={dispatch} state={state} toast={toast} />
      </NavContext.Provider>
    </ToastContext.Provider>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  plus: { position: 'absolute', right: 48, bottom: 40 },
});
