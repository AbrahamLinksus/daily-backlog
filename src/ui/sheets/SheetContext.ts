import { createContext } from 'react';
import type { HostInstance } from 'react-native';

/** True for the sheet on top, the only one shown. */
export const SheetOnTop = createContext(true);

/** Where a sheet says that it holds unsaved text. Outside the shell nobody listens. */
export const SheetUnsaved = createContext<(unsaved: boolean) => void>(() => undefined);

/** Where a sheet says that a save is running. Outside the shell nobody listens. */
export const SheetSaving = createContext<(saving: boolean) => void>(() => undefined);

/**
 * What a sheet's Close does: it asks first when text would be lost. Null outside the shell. After a
 * save a sheet uses `nav.close`, which never asks.
 */
export const SheetLeave = createContext<(() => void) | null>(null);

/** Scrolls the sheet until `target` is in view. Outside a sheet's card nothing scrolls. */
export const SheetReveal = createContext<(target: HostInstance) => void>(() => undefined);
