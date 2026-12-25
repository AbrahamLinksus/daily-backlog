/** What the review's buttons do. One choice at a time, and none just after the sheet appears. */
import { useRef } from 'react';

import { IGNORED } from '../../components/useOnce';
import { useAction } from '../../hooks/useAction';
import { useNav } from '../../nav/NavContext';
import { useServices } from '../../services';
import { useSettled } from '../task/useSettled';

export function useChoices(id: string) {
  const { actions } = useServices();
  const run = useAction();
  const nav = useNav();
  const settled = useSettled();
  const saving = useRef(false);
  const free = () => !saving.current && settled();

  const save = (change: () => Promise<{ message: string }>) => {
    if (!free()) return IGNORED;
    saving.current = true;
    return run(change).then(() => {
      saving.current = false;
    });
  };
  const ask = (k: 'pick' | 'delete') => {
    if (!free()) return IGNORED;
    nav.open({ k, id, inReview: true });
    return undefined;
  };

  return {
    tomorrow: () => save(() => actions.toTomorrow(id)),
    anotherDay: () => ask('pick'),
    toBacklog: () => save(() => actions.toBacklog(id)),
    done: () => save(() => actions.setDone(id, true)),
    remove: () => ask('delete'),
  };
}

export type ReviewChoices = ReturnType<typeof useChoices>;
