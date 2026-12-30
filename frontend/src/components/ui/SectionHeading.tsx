import type { ReactNode } from 'react';

interface SectionHeadingProps {
  eyebrow: string;
  title: ReactNode;
  description?: ReactNode;
  align?: 'left' | 'center';
  titleId?: string;
  className?: string;
}

export function SectionHeading({
  eyebrow,
  title,
  description,
  align = 'left',
  titleId,
  className = '',
}: SectionHeadingProps) {
  const isCentered = align === 'center';

  return (
    <div className={`${isCentered ? 'mx-auto text-center' : ''} ${className}`}>
      <p
        className={`inline-flex items-center gap-3 font-mono text-[11px] font-medium uppercase tracking-[0.24em] text-peach ${
          isCentered ? 'justify-center' : ''
        }`}
      >
        <span
          aria-hidden="true"
          className="relative flex h-1.5 w-1.5 shrink-0 rounded-full bg-sun shadow-[0_0_10px_rgba(255,227,163,0.8)]"
        />
        <span
          aria-hidden="true"
          className="h-px w-7 bg-gradient-to-r from-coral via-rose to-transparent"
        />
        {eyebrow}
      </p>
      <h2
        id={titleId}
        className={`mt-5 max-w-3xl text-balance font-display text-[clamp(2.15rem,4.5vw,3.7rem)] font-semibold leading-[1.02] tracking-[-0.035em] text-ink ${
          isCentered ? 'mx-auto' : ''
        }`}
      >
        {title}
      </h2>
      {description && (
        <p
          className={`mt-5 max-w-2xl text-pretty text-[15px] leading-7 text-ink-muted sm:text-base sm:leading-8 ${
            isCentered ? 'mx-auto' : ''
          }`}
        >
          {description}
        </p>
      )}
    </div>
  );
}
