/** Placeholder until this sheet's own task. */
import { taskText } from '../../domain/text';
import type { Sheet } from '../nav/navReducer';
import { Placeholder } from './Placeholder';

export function TaskSheet(_: { sheet: Extract<Sheet, { k: 'task' }> }) {
  return <Placeholder title={taskText.heading} />;
}
