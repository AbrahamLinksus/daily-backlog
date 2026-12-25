import { useEffect, useState } from 'react';
import { Linking } from 'react-native';

export interface IncomingLink {
  url: string;
  /** Goes up with each link, so that the same one twice counts twice. */
  n: number;
}

/** The link that started the app, then each one opened while it runs. */
export function useIncomingLink(): IncomingLink | null {
  const [link, setLink] = useState<IncomingLink | null>(null);
  useEffect(() => {
    let live = true;
    const opened = Linking.addEventListener('url', ({ url }) =>
      setLink((last) => ({ url, n: (last?.n ?? 0) + 1 })),
    );
    void Linking.getInitialURL().then(
      (url) => {
        if (!live || !url) return;
        // One opened in the meantime is newer.
        setLink((last) => last ?? { url, n: 0 });
      },
      () => undefined,
    );
    return () => {
      live = false;
      opened.remove();
    };
  }, []);
  return link;
}
