/**
 * Stand-ins for the screens and sheets, so that the shell's tests do not change when those are
 * built. Each uses the shell only as a real one would.
 */
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { useNow } from '../../../src/ui/hooks/useNow';
import { useTasks } from '../../../src/ui/hooks/useTasks';
import { useNav, type Nav } from '../../../src/ui/nav/NavContext';
import type { Sheet } from '../../../src/ui/nav/navReducer';
import { useToast, type ShowToast } from '../../../src/ui/nav/ToastContext';
import { SheetFrame } from '../../../src/ui/sheets/SheetFrame';
import { useUnsaved } from '../../../src/ui/sheets/useUnsaved';

/** The shell's doors, as the Today stand-in was last given them. */
export const shell: { nav?: Nav; say?: ShowToast } = {};

export function TodayStandIn() {
  const nav = useNav();
  const say = useToast();
  useEffect(() => {
    Object.assign(shell, { nav, say });
  });
  return (
    <View testID="today-screen">
      <Text>stand-in today</Text>
    </View>
  );
}

export function BacklogStandIn() {
  return <Text>{`stand-in backlog ${useTasks().length}`}</Text>;
}

export function WeekStandIn() {
  return <Text>{`stand-in week ${useNow().day}`}</Text>;
}

/** Its button stands for typing something, and for saving it. */
export function SheetStandIn({ sheet }: { sheet: Sheet }) {
  const [typed, setTyped] = useState(false);
  useUnsaved(typed);
  return (
    <SheetFrame title={`sheet ${sheet.k}`}>
      <Pressable onPress={() => setTyped(!typed)} testID={`type-${sheet.k}`}>
        <Text>{typed ? `typed in ${sheet.k}` : `empty ${sheet.k}`}</Text>
      </Pressable>
    </SheetFrame>
  );
}
