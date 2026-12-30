import { useEffect, useRef } from 'react';
import { useReducedMotion } from './useReducedMotion';

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function requestFrame(callback: FrameRequestCallback): number {
  if (typeof window.requestAnimationFrame === 'function') {
    return window.requestAnimationFrame(callback);
  }

  return window.setTimeout(() => callback(0), 16);
}

function cancelFrame(handle: number) {
  if (typeof window.cancelAnimationFrame === 'function') {
    window.cancelAnimationFrame(handle);
  } else {
    window.clearTimeout(handle);
  }
}

/**
 * Drives the hero's CSS depth layers. Writes unitless custom properties
 * (`--hero-scroll`, `--hero-pointer-x`, `--hero-pointer-y`) that the landing
 * stylesheet turns into transforms, keeping all motion on the compositor.
 */
export function useHeroParallax<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    const element = ref.current;
    if (!element || reducedMotion || typeof window === 'undefined') return;

    let scrollFrame: number | null = null;
    let pointerFrame: number | null = null;
    let pointerX = 0;
    let pointerY = 0;

    const applyScroll = () => {
      scrollFrame = null;
      const height = element.offsetHeight || window.innerHeight || 1;
      const progress = clamp(window.scrollY / height, 0, 1);
      element.style.setProperty('--hero-scroll', progress.toFixed(4));
    };

    const scheduleScroll = () => {
      if (scrollFrame !== null) return;
      scrollFrame = requestFrame(applyScroll);
    };

    const applyPointer = () => {
      pointerFrame = null;
      element.style.setProperty('--hero-pointer-x', pointerX.toFixed(3));
      element.style.setProperty('--hero-pointer-y', pointerY.toFixed(3));
    };

    const schedulePointer = () => {
      if (pointerFrame !== null) return;
      pointerFrame = requestFrame(applyPointer);
    };

    const handlePointerMove = (event: PointerEvent) => {
      if (event.pointerType && event.pointerType !== 'mouse') return;

      const width = window.innerWidth || 1;
      const height = window.innerHeight || 1;
      pointerX = clamp((event.clientX / width - 0.5) * 2, -1, 1);
      pointerY = clamp((event.clientY / height - 0.5) * 2, -1, 1);
      schedulePointer();
    };

    const handlePointerLeave = () => {
      pointerX = 0;
      pointerY = 0;
      schedulePointer();
    };

    applyScroll();
    window.addEventListener('scroll', scheduleScroll, { passive: true });
    window.addEventListener('resize', scheduleScroll, { passive: true });
    element.addEventListener('pointermove', handlePointerMove, { passive: true });
    element.addEventListener('pointerleave', handlePointerLeave, { passive: true });

    return () => {
      window.removeEventListener('scroll', scheduleScroll);
      window.removeEventListener('resize', scheduleScroll);
      element.removeEventListener('pointermove', handlePointerMove);
      element.removeEventListener('pointerleave', handlePointerLeave);

      if (scrollFrame !== null) cancelFrame(scrollFrame);
      if (pointerFrame !== null) cancelFrame(pointerFrame);

      element.style.removeProperty('--hero-scroll');
      element.style.removeProperty('--hero-pointer-x');
      element.style.removeProperty('--hero-pointer-y');
    };
  }, [reducedMotion]);

  return ref;
}
