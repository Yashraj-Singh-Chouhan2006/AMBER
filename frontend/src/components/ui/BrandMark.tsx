interface BrandMarkProps {
  compact?: boolean;
  className?: string;
}

/**
 * Embers Foundry geometric orbital-flame reticle matching the AMBER landing stage.
 */
export function BrandMark({ compact = false, className = '' }: BrandMarkProps) {
  return (
    <span className={`group/brand inline-flex items-center gap-3 ${className}`}>
      <span className="relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[#5D3827] bg-[#1F1815] shadow-[inset_0_1px_0_rgba(237,227,218,0.08)] transition-[border-color,transform] duration-300 group-hover/brand:-translate-y-0.5 group-hover/brand:border-[#C5794B]">
        <svg
          viewBox="0 0 56 56"
          className="h-7 w-7 text-[#EDE3DA]"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          aria-hidden="true"
          focusable="false"
        >
          <circle cx="28" cy="28" r="24" />
          <circle
            cx="28"
            cy="28"
            r="19"
            strokeWidth="0.9"
            strokeDasharray="1.5 3"
            strokeOpacity="0.65"
          />
          <path
            d="M28 13c4 6 8.5 9 8.5 15.5a8.5 8.5 0 0 1-17 0c0-3.8 1.8-5.8 3.8-7.6 0 2.8 1 4.8 2.8 5.6-.9-4.8 0-8.6 1.9-13.5Z"
            fill="#C5794B"
            stroke="none"
          />
          <path d="M18 41h20" strokeLinecap="round" strokeOpacity="0.7" />
        </svg>
      </span>
      {!compact && (
        <span className="flex flex-col leading-none">
          <span className="font-display text-[18px] font-bold tracking-[0.2em] text-[#EDE3DA]">
            AMBER
          </span>
          <span className="mt-1.5 font-mono text-[9px] font-medium uppercase tracking-[0.22em] text-[#847469]">
            Earth Observation
          </span>
        </span>
      )}
    </span>
  );
}
