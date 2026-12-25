/**
 * Draws the toast, in the page or in the sheets' window. One that moves between the two is not
 * announced or slid in again.
 */
import { useEffect, useState } from 'react';

import { Toast } from '../components/Toast';
import type { ToastState } from './useToastState';

type Props = { toast: ToastState; above: number };

function Slot({ toast, above }: Props) {
  const { message, id, drawn, markDrawn, hide } = toast;
  const [again] = useState(drawn === id);
  useEffect(() => markDrawn(id), [id, markDrawn]);
  return <Toast above={above} again={again} id={id} message={message} onHide={hide} />;
}

export function ToastSlot({ toast, above }: Props) {
  return toast.message === null ? null : <Slot above={above} key={toast.id} toast={toast} />;
}
