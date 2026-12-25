/** Placeholder until this sheet's own task. */
import { scheduleText } from '../../domain/text';
import { Placeholder } from './Placeholder';

export function AddSheet() {
  return <Placeholder title={scheduleText.newTask} />;
}
