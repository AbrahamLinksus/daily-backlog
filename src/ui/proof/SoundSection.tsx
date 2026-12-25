import { Text } from 'react-native';

import { notAcceptedText, saveFailedText } from '../../domain/text';
import { Button } from '../components/Button';
import { useServices } from '../services';
import { LoadedView, NoticeLine, Section } from './parts';
import { styles } from './styles';
import { useAction, type Notice } from './useAction';
import { useSound } from './useProofData';
const MISSING = "Your sound file is missing. The phone's default plays.";

export function SoundSection() {
  const { proof } = useServices();
  const { state, reload } = useSound();
  const { busy, notice, run } = useAction();

  /** Reads the choice again even after a failure, as it may have been saved. */
  const change = (work: () => Promise<Notice | null>) =>
    run(async () => {
      try {
        return await work();
      } finally {
        await reload();
      }
    }, saveFailedText);

  const choose = () =>
    change(async () => {
      const refusal = await proof.chooseSound();
      if (refusal === null) return null;
      // A refused file stays refused; only an unaccepted publish is repeated.
      return { text: refusal, bad: true, retried: refusal === notAcceptedText.sound };
    });
  const crew = () =>
    change(async () => {
      const problem = await proof.useCrewTone();
      return problem ? { text: problem, bad: true, retried: true } : null;
    });

  return (
    <Section title="Reminder sound">
      <LoadedView
        state={state}
        name="sound"
        failure="The sound choice could not be read."
        retry={reload}
      >
        {({ choice, missing }) => (
          <>
            <Text style={missing ? styles.error : styles.text} testID="sound-current">
              {missing
                ? MISSING
                : choice === 'file'
                  ? 'Using your sound file'
                  : 'Using a Crew tone'}
            </Text>
            <Button
              label="Use a Crew tone"
              testID="use-crew-tone"
              outline
              disabled={busy}
              onPress={() => void crew()}
            />
            <Button
              label={choice === 'file' ? 'Replace the sound file' : 'Choose a sound file'}
              testID="choose-sound"
              disabled={busy}
              onPress={() => void choose()}
            />
          </>
        )}
      </LoadedView>
      <NoticeLine notice={notice} testID="sound-notice" />
    </Section>
  );
}
