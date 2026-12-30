import { useId } from 'react';

interface BrandMarkProps {
  compact?: boolean;
  className?: string;
}

/**
 * Dusk Watch brand mark: a pale sun setting behind three layered geometric
 * ridges. The sun lifts slightly on hover while the ridges hold their ground.
 */
export function BrandMark({ compact = false, className = '' }: BrandMarkProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const skyId = `brand-sky-${uid}`;
  const sunId = `brand-sun-${uid}`;

  return (
    <span className={`group/brand inline-flex items-center gap-3 ${className}`}>
      <span className="relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-[13px] border border-sun/30 bg-[#1c0e2b] shadow-[inset_0_1px_0_rgba(255,241,226,0.18),0_10px_26px_-12px_rgba(255,107,94,0.65)] transition-[border-color,box-shadow,translate] duration-500 ease-out-expo group-hover/brand:-translate-y-0.5 group-hover/brand:border-sun/60 group-hover/brand:shadow-[inset_0_1px_0_rgba(255,241,226,0.24),0_14px_32px_-12px_rgba(255,107,94,0.85)]">
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true" focusable="false">
          <defs>
            <linearGradient id={skyId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#371549" />
              <stop offset="44%" stopColor="#b6215f" />
              <stop offset="76%" stopColor="#ff6b5e" />
              <stop offset="100%" stopColor="#ffb07c" />
            </linearGradient>
            <radialGradient id={sunId} cx="38%" cy="34%" r="72%">
              <stop offset="0%" stopColor="#fff8dc" />
              <stop offset="58%" stopColor="#ffe3a3" />
              <stop offset="100%" stopColor="#ffb07c" />
            </radialGradient>
          </defs>
          <rect width="40" height="40" fill={`url(#${skyId})`} />
          <circle
            cx="25"
            cy="17.5"
            r="7.4"
            fill={`url(#${sunId})`}
            className="transition-[translate] duration-500 ease-out-expo group-hover/brand:-translate-y-[1.5px]"
          />
          <path d="M0 27 L8 21.5 L15 25 L23 19.5 L31 25 L40 21.5 L40 40 L0 40 Z" fill="#6a3276" />
          <path d="M0 31 L10 27.5 L19 31 L28 26.5 L40 31 L40 40 L0 40 Z" fill="#3c1c50" />
          <path d="M0 36 L12 33 L24 36 L34 33 L40 35 L40 40 L0 40 Z" fill="#180c24" />
        </svg>
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-[12px] ring-1 ring-inset ring-white/10"
        />
      </span>
      {!compact && (
        <span className="flex flex-col leading-none">
          <span className="font-display text-[18px] font-semibold tracking-[0.2em] text-ink">
            AMBER
          </span>
          <span className="mt-1.5 font-mono text-[9px] font-medium uppercase tracking-[0.24em] text-ink-faint">
            Earth Observation
          </span>
        </span>
      )}
    </span>
  );
}
