/** The hidden key field and Connect. */
import { connectText } from '../../../domain/textSync';
import { Button } from '../../components/Button';
import { Notice } from '../../components/Notice';
import { TextField } from '../../components/TextField';

interface Props {
  value: string;
  onChange: (text: string) => void;
  onSubmit: () => void | Promise<unknown>;
  busy: boolean;
  error: string | null;
}

export function KeyForm({ value, onChange, onSubmit, busy, error }: Props) {
  return (
    <>
      <TextField
        editable={!busy}
        label={connectText.keyField}
        note={connectText.keyHint}
        onChangeText={onChange}
        onSubmitEditing={() => void onSubmit()}
        secret
        testID="connect-key"
        value={value}
      />
      {error === null ? null : <Notice message={error} />}
      <Button
        busy={busy}
        disabled={!busy && value.trim() === ''}
        label={busy ? connectText.connecting : connectText.connect}
        onPress={onSubmit}
        testID="connect-submit"
      />
    </>
  );
}
