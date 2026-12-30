interface RidgeDividerProps {
  className?: string;
  flip?: boolean;
}

/**
 * Layered ridgeline silhouette used as an elegant section seam. The color is
 * inherited from the previous section via `currentColor` / text color class.
 */
export function RidgeDivider({ className = '', flip = false }: RidgeDividerProps) {
  return (
    <div
      aria-hidden="true"
      className={`ridge-divider ${flip ? 'rotate-180' : ''} ${className}`}
    >
      <svg viewBox="0 0 1440 96" preserveAspectRatio="none" className="h-full w-full" focusable="false">
        <path
          d="M0 0 H1440 V34 L1338 52 L1226 32 L1108 58 L1002 36 L884 62 L770 40 L652 64 L548 38 L438 60 L332 34 L220 54 L108 32 L0 50 Z"
          fill="currentColor"
          opacity="0.66"
        />
        <path
          d="M0 0 H1440 V46 L1346 62 L1244 44 L1120 70 L992 48 L872 74 L746 50 L630 76 L514 50 L398 72 L286 46 L174 66 L78 48 L0 62 Z"
          fill="currentColor"
        />
      </svg>
    </div>
  );
}
