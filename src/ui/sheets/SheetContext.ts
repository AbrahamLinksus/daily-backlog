import { createContext } from 'react';

/** True for the sheet on top, the only one shown. */
export const SheetOnTop = createContext(true);

/** Where a sheet says that it holds unsaved text. Outside the shell nobody listens. */
export const SheetUnsaved = createContext<(unsaved: boolean) => void>(() => undefined);
