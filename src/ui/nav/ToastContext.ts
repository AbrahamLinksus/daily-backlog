/** One toast at a time, for the whole app (LLD §9.1). */
import { createContext, useContext } from 'react';

export type ShowToast = (message: string) => void;

export const ToastContext = createContext<ShowToast | null>(null);

export function useToast(): ShowToast {
  const show = useContext(ToastContext);
  if (!show) throw new Error('No ToastContext above this component');
  return show;
}
