/** What screens and sheets use to move around (LLD §9.1). */
import { createContext, useContext } from 'react';

import type { Sheet, Tab } from './navReducer';

export interface Nav {
  tab: Tab;
  sheets: Sheet[];
  /** Closes all sheets and shows the tab. */
  go(t: Tab): void;
  open(s: Sheet): void;
  /** Inside a sheet, `replace` and `close` mean that sheet, also when called late. */
  replace(s: Sheet): void;
  close(): void;
}

export const NavContext = createContext<Nav | null>(null);

export function useNav(): Nav {
  const nav = useContext(NavContext);
  if (!nav) throw new Error('No NavContext above this component');
  return nav;
}
