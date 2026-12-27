/** Connect Notion: the key, the database, changing either and Disconnect (US-17, F-8). */
import { useCallback } from 'react';
import { ActivityIndicator } from 'react-native';

import { commonText } from '../../domain/text';
import { connectScreenText, connectText } from '../../domain/textSync';
import { Button } from '../components/Button';
import { Notice } from '../components/Notice';
import { useServices } from '../services';
import { colors } from '../theme/tokens';
import { useLoad } from '../useLoad';
import { Connected } from './connect/Connected';
import { DatabaseList } from './connect/DatabaseList';
import { KeyForm } from './connect/KeyForm';
import { Questions } from './connect/Questions';
import { connectedDatabase, useConnect } from './connect/useConnect';
import { SheetFrame } from './SheetFrame';

function Steps({ connected }: { connected: boolean }) {
  const connect = useConnect(connected);
  const { step, asked, busy, error } = connect;
  if (asked) return <Questions asked={asked} connect={connect} />;
  return (
    <SheetFrame title={connectText.heading}>
      {step.k === 'key' ? (
        <KeyForm
          busy={busy !== null}
          error={error?.text ?? null}
          onChange={connect.setKey}
          onSubmit={connect.submit}
          value={connect.key}
        />
      ) : null}
      {step.k === 'list' ? (
        <DatabaseList
          busy={busy}
          error={error}
          found={step.found}
          onDisconnect={connect.askDisconnect}
          onOtherKey={() => connect.keyAgain(step.rekey)}
          onPick={connect.pick}
        />
      ) : null}
      {step.k === 'connected' ? (
        <Connected
          busy={busy !== null}
          error={error?.text ?? null}
          onDatabase={() => connect.keyAgain(false)}
          onDisconnect={connect.askDisconnect}
          onKey={() => connect.keyAgain(true)}
        />
      ) : null}
    </SheetFrame>
  );
}

export function ConnectSheet() {
  const { store } = useServices();
  const read = useCallback(async () => (await connectedDatabase(store)) !== null, [store]);
  const { state, reload } = useLoad(read);
  if (state.status === 'ready') return <Steps connected={state.value} />;
  return (
    <SheetFrame title={connectText.heading}>
      {state.status === 'loading' ? (
        <ActivityIndicator accessibilityLabel={connectScreenText.loading} color={colors.accent} />
      ) : (
        <>
          <Notice message={connectText.failed} />
          <Button
            label={commonText.tryAgain}
            onPress={reload}
            outline
            snug
            testID="connect-retry"
          />
        </>
      )}
    </SheetFrame>
  );
}
