/**
 * Draws the toast, in the page or in the sheets' window. One that moves between the two is not
 * announced or slid in again.
 */
import { useEffect, useState } from 'react';

import { Toast } from '../components/Toast';
import type { ToastState } from './useToastState';

type Props = {
  toast: ToastState;
  above: number;
  atTop?: boolean;
  onHeight?: (height: number) => void;
};

function Slot({ toast, ...place }: Props) {
  const { message, id, drawn, markDrawn, hide } = toast;
  const [again] = useState(drawn === id);
  useEffect(() => markDrawn(id), [id, markDrawn]);
  return <Toast {...place} again={again} id={id} message={message} onHide={hide} />;
}

export function ToastSlot(props: Props) {
  return props.toast.message === null ? null : <Slot key={props.toast.id} {...props} />;
}
