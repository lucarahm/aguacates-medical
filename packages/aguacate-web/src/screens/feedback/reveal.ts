import { useEffect, useRef, useState } from 'react';

const reducedMotion = () => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const canObserve = () => typeof IntersectionObserver !== 'undefined';

/**
 * Reveals an element once, with a short fade, when it first comes into view. Nothing moves.
 * Without IntersectionObserver or with "reduce motion" set, the element is visible from the start.
 */
export const useReveal = <T extends HTMLElement>() => {
  const ref = useRef<T>(null);
  const [revealed, setRevealed] = useState(() => reducedMotion() || !canObserve());

  useEffect(() => {
    const el = ref.current;
    if (!el || revealed) {
      return undefined;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setRevealed(true);
          observer.disconnect();
        }
      },
      { threshold: 0.04 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [revealed]);

  return { ref, className: revealed ? 'is-revealed' : 'is-hidden' };
};
