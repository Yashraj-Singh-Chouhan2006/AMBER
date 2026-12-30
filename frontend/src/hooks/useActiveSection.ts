import { useEffect, useState } from 'react';

const SECTION_IDS = ['platform', 'how-it-works', 'satellite', 'ai-detection', 'technology'] as const;

function computeActiveSection(): string | null {
  if (typeof window === 'undefined' || typeof document === 'undefined') return null;

  const marker = window.scrollY + window.innerHeight * 0.38;
  let activeHref: string | null = null;

  for (const id of SECTION_IDS) {
    const section = document.getElementById(id);
    if (!section) continue;

    const top = section.getBoundingClientRect().top + window.scrollY;
    const bottom = top + section.offsetHeight;
    if (marker >= top && marker < bottom) {
      activeHref = `#${id}`;
    }
  }

  return activeHref;
}

/**
 * Tracks which landing section is currently under the reading line so the
 * navigation can show a subtle active state. rAF-throttled and passive.
 */
export function useActiveSection(): string | null {
  const [activeHref, setActiveHref] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    let frame: number | null = null;

    const update = () => {
      frame = null;
      const next = computeActiveSection();
      setActiveHref((previous) => (previous === next ? previous : next));
    };

    const scheduleUpdate = () => {
      if (frame !== null) return;
      frame =
        typeof window.requestAnimationFrame === 'function'
          ? window.requestAnimationFrame(update)
          : window.setTimeout(update, 16);
    };

    const cancelUpdate = () => {
      if (frame === null) return;
      if (typeof window.cancelAnimationFrame === 'function') {
        window.cancelAnimationFrame(frame);
      } else {
        window.clearTimeout(frame);
      }
      frame = null;
    };

    scheduleUpdate();
    window.addEventListener('scroll', scheduleUpdate, { passive: true });
    window.addEventListener('resize', scheduleUpdate, { passive: true });

    return () => {
      window.removeEventListener('scroll', scheduleUpdate);
      window.removeEventListener('resize', scheduleUpdate);
      cancelUpdate();
    };
  }, []);

  return activeHref;
}
