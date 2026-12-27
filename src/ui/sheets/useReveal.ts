/** Scrolls a sheet to something that opened inside it, such as the question about a picture. */
import { useCallback, useEffect, useRef } from 'react';
import type {
  HostInstance,
  LayoutChangeEvent,
  NativeScrollEvent,
  NativeSyntheticEvent,
  ScrollViewInstance,
} from 'react-native';

import { useLiveReducedMotion } from '../hooks/useLiveReducedMotion';

/** Room kept between it and the edge of the view. */
const MARGIN = 8;

/** `covered` is how much of the view's lower edge lies under the system's buttons. */
export function useReveal(covered: number) {
  // Held aside, so that a change of the setting does not make `reveal` anew and scroll again.
  const reduced = useLiveReducedMotion();
  const still = useRef(reduced);
  useEffect(() => {
    still.current = reduced;
  }, [reduced]);
  const ref = useRef<ScrollViewInstance>(null);
  const offset = useRef(0);
  const height = useRef(0);
  const under = useRef(covered);
  useEffect(() => {
    under.current = covered;
  }, [covered]);

  /** Down until its end shows, but never past its start: that comes first when it is too tall. */
  const reveal = useCallback((target: HostInstance) => {
    // A frame later, when the content has grown by what opened.
    requestAnimationFrame(() => {
      const content = ref.current?.getInnerViewRef();
      if (!content) return;
      target.measureLayout(content, (_left, top, _width, tall) => {
        const end = top + tall + MARGIN - (height.current - under.current);
        const to = Math.max(0, Math.min(top - MARGIN, Math.max(offset.current, end)));
        if (to !== offset.current) ref.current?.scrollTo({ y: to, animated: !still.current });
      });
    });
  }, []);

  const watch = {
    ref,
    scrollEventThrottle: 16,
    onLayout: (event: LayoutChangeEvent) => {
      height.current = event.nativeEvent.layout.height;
    },
    onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      offset.current = event.nativeEvent.contentOffset.y;
    },
  };
  return { reveal, watch };
}
