import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from './useReducedMotion';

function canObserveVisibility(): boolean {
  return typeof window !== 'undefined' && typeof IntersectionObserver !== 'undefined';
}

export function useReveal<T extends HTMLElement = HTMLDivElement>() {
  const ref = useRef<T>(null);
  const reducedMotion = useReducedMotion();
  const observationSupported = canObserveVisibility();
  const [hasIntersected, setHasIntersected] = useState(false);

  useEffect(() => {
    if (reducedMotion || !observationSupported) return;

    const element = ref.current;
    if (!element) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setHasIntersected(true);
          observer.disconnect();
        }
      },
      { threshold: 0.08, rootMargin: '0px 0px -6% 0px' },
    );

    observer.observe(element);
    return () => observer.disconnect();
  }, [observationSupported, reducedMotion]);

  const isVisible = hasIntersected || reducedMotion || !observationSupported;

  return { ref, isVisible };
}
