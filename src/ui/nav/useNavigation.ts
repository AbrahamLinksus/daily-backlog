/** The shell's navigation state, fed by links, the back button and the tasks there are. */
import { useEffect, useMemo, useReducer, type Dispatch } from 'react';
import { BackHandler } from 'react-native';

import type { IncomingLink } from '../hooks/useIncomingLink';
import { useTasks } from '../hooks/useTasks';
import { useServices } from '../services';
import { linkAction } from './links';
import type { Nav } from './NavContext';
import { initialNav, navReducer, type NavAction, type NavState } from './navReducer';

/** With `key`, `replace` and `close` mean that one sheet. */
export function navFor(state: NavState, dispatch: Dispatch<NavAction>, key?: number): Nav {
  return {
    tab: state.tab,
    sheets: state.sheets.map((entry) => entry.sheet),
    go: (tab) => dispatch({ type: 'go', tab }),
    open: (sheet) => dispatch({ type: 'open', sheet }),
    replace: (sheet) => dispatch({ type: 'replace', sheet, key }),
    close: () => dispatch({ type: 'close', key }),
  };
}

export function useNavigation(link: IncomingLink | null) {
  const [state, dispatch] = useReducer(navReducer, initialNav);
  const { clock } = useServices();
  const tasks = useTasks();
  const atRoot = state.tab === 'today' && state.sheets.length === 0;

  useEffect(() => {
    const action = link && linkAction(link.url, clock.now().day);
    if (action) dispatch(action);
  }, [link, clock]);

  // A sheet about a task that is gone, or never was, closes.
  useEffect(() => {
    dispatch({ type: 'prune', taskIds: new Set(tasks.map((t) => t.id)) });
  }, [tasks, state.sheets]);

  // While a sheet is open its Modal takes the back button. On Today with none, Android does.
  useEffect(() => {
    if (atRoot) return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      dispatch({ type: 'back' });
      return true;
    });
    return () => sub.remove();
  }, [atRoot]);

  const nav = useMemo(() => navFor(state, dispatch), [state]);
  return { state, dispatch, nav };
}
