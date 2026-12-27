/** The three questions: another database, one that is gone, and Disconnect. */
import { commonText } from '../../../domain/text';
import { changeDatabaseText, connectScreenText, disconnectText } from '../../../domain/textSync';
import { Question } from '../Question';
import type { Asked, Connect } from './useConnect';

function wordsOf(asked: Asked, connect: Connect) {
  switch (asked.k) {
    case 'change':
      return {
        title: changeDatabaseText.title,
        body:
          asked.unsent > 0 ? changeDatabaseText.bodyWaiting(asked.unsent) : changeDatabaseText.body,
        label: changeDatabaseText.confirm,
        yes: () => connect.confirmChange(asked.database),
        id: 'connect-change',
      };
    case 'gone':
      return {
        title: changeDatabaseText.oldGoneTitle,
        body: changeDatabaseText.oldGoneBody(asked.deletions),
        label: changeDatabaseText.oldGoneConfirm,
        yes: () => connect.confirmGone(asked.database),
        id: 'connect-gone',
      };
    case 'disconnect':
      return {
        title: disconnectText.title,
        body:
          asked.refused && asked.unsent > 0
            ? connectScreenText.disconnectRefused(asked.unsent)
            : disconnectText.body(asked.unsent),
        label: disconnectText.confirm,
        yes: connect.confirmDisconnect,
        id: 'connect-disconnect',
      };
  }
}

export function Questions({ asked, connect }: { asked: Asked; connect: Connect }) {
  const { title, body, label, yes, id } = wordsOf(asked, connect);
  return (
    <Question
      body={body}
      busy={connect.busy !== null}
      risky={{ label, onPress: yes, testID: `${id}-confirm` }}
      safe={{ label: commonText.cancel, onPress: connect.cancel, testID: `${id}-cancel` }}
      testID={`${id}-answers`}
      title={title}
    />
  );
}
