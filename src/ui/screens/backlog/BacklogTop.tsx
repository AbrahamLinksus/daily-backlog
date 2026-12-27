/** Above the rows: the screen's heading, and the question about an empty Notion while it is open. */
import { StyleSheet } from 'react-native';

import { SyncNotice } from '../../components/SyncNotice';
import { useEmptyQuestion } from '../../hooks/useEmptyQuestion';
import { BacklogHeader } from './BacklogHeader';

export function BacklogTop({ count, gutter }: { count: number; gutter: number }) {
  const question = useEmptyQuestion();
  return (
    <>
      <BacklogHeader count={count} gutter={gutter} />
      {question ? (
        <SyncNotice
          // New words take no tap at once.
          key={question.message}
          {...question}
          style={{ ...styles.apart, marginHorizontal: gutter }}
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({ apart: { marginBottom: 16 } });
