/** Choosing a state's picture. A poor one waits for Keep it, and the old one stays until then. */
import { useRef, useState, type RefObject } from 'react';
import type { HostInstance } from 'react-native';

import { PackFullError, PictureRejectedError } from '../../../domain/errors';
import { saveFailedText } from '../../../domain/text';
import { packText } from '../../../domain/textPacks';
import type { CharacterState } from '../../../domain/task';
import { DOUBLE_TAP_MS } from '../../components/useOnce';
import { useServices, type Services } from '../../services';
import { useFocusBack } from './useFocusBack';
import { useJob, usePick } from './useJob';

type PictureReport = Awaited<ReturnType<Services['characters']['checkPicture']>>;

export type PoorPicture = { uri: string; report: PictureReport };

function pictureProblem(error: unknown): string {
  if (error instanceof PictureRejectedError) return packText.badPicture;
  return error instanceof PackFullError ? packText.full : saveFailedText;
}

/** The check and the save of a chosen file, as one job. */
function usePictureJobs(
  packId: string,
  state: CharacterState,
  reload: () => Promise<void>,
  asking: () => void,
) {
  const { characters } = useServices();
  const job = useJob();
  const [poor, setPoor] = useState<PoorPicture | null>(null);
  /** Each choice takes a turn: an overtaken one neither asks nor saves. */
  const turn = useRef(0);

  const set = (uri: string) => characters.setPicture(packId, state, uri);
  const run = (call: () => Promise<void>) => job({ call, failed: pictureProblem, after: reload });
  const check = (uri: string) => {
    const mine = (turn.current += 1);
    return run(async () => {
      const report = await characters.checkPicture(uri);
      if (mine !== turn.current) return;
      if (report.cutOff || !report.seeThrough) {
        asking();
        setPoor({ uri, report });
      } else await set(uri);
    });
  };
  const keepAs = (uri: string) => {
    turn.current += 1;
    return run(() => set(uri));
  };
  return { poor, setPoor, check, keepAs };
}

/**
 * The question stays, its buttons busy, until the answer is worked through and a double tap's time
 * has passed: otherwise the rows below would move up under the second tap.
 */
function useAnswer(
  poor: PoorPicture | null,
  setPoor: ReturnType<typeof usePictureJobs>['setPoor'],
) {
  const held = useRef(false);
  const [answering, setAnswering] = useState(false);
  /** `work` answers false if it did nothing, and the question then simply stays. */
  const answer = async (work: (asked: PoorPicture) => Promise<boolean>) => {
    if (!poor || held.current) return;
    held.current = true;
    setAnswering(true);
    const quiet = new Promise<void>((resolve) => setTimeout(resolve, DOUBLE_TAP_MS));
    if (await work(poor)) {
      await quiet;
      // A newer question, about the other picture, is left where it is.
      setPoor((now) => (now === poor ? null : now));
    }
    held.current = false;
    setAnswering(false);
  };
  return { answering, answer };
}

export function usePictureChoice(
  packId: string,
  state: CharacterState,
  reload: () => Promise<void>,
  name: RefObject<HostInstance | null>,
) {
  const { pickers } = useServices();
  const pick = usePick();
  const focus = useFocusBack(name);
  const { poor, setPoor, check, keepAs } = usePictureJobs(packId, state, reload, focus.stay);
  const { answering, answer } = useAnswer(poor, setPoor);
  const open = () => pick(() => pickers.pickPicture(), packText.badPicture);

  /** Change and Add stand above the question, so it can go at once. */
  const choose = async () => {
    const uri = await open();
    if (!uri) return;
    if (poor) focus.back();
    setPoor(null);
    await check(uri);
  };
  const keep = () =>
    answer(async ({ uri }) => {
      focus.back();
      await keepAs(uri);
      return true;
    });
  /** Closing the picker leaves the old picture, which is the way out of the question. */
  const another = () =>
    answer(async () => {
      const uri = await open();
      if (uri !== undefined) focus.back();
      if (uri) await check(uri);
      return uri !== undefined;
    });

  return { poor, answering, choose, keep, another };
}
