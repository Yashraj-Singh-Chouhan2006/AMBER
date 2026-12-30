import type { CSSProperties, ReactNode } from 'react';
import { useReveal } from '../../hooks/useReveal';

export type RevealVariant = 'rise' | 'soft' | 'zoom' | 'fade';

interface RevealProps {
  children: ReactNode;
  className?: string;
  delay?: number;
  variant?: RevealVariant;
}

export function Reveal({ children, className = '', delay = 0, variant = 'rise' }: RevealProps) {
  const { ref, isVisible } = useReveal<HTMLDivElement>();

  return (
    <div
      ref={ref}
      data-variant={variant}
      className={`reveal ${isVisible ? 'reveal-visible' : 'reveal-hidden'} ${className}`}
      style={{ '--reveal-delay': `${delay}ms` } as CSSProperties}
    >
      {children}
    </div>
  );
}
