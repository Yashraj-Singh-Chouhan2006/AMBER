import { AlertTriangle, Inbox, RefreshCw } from 'lucide-react';
import type { ReactNode } from 'react';

export function SkeletonBlock({ className = 'h-4 w-full' }: { className?: string }) {
  return <div className={`dash-skeleton rounded-md ${className}`} />;
}

export function SummaryCardsSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {Array.from({ length: 4 }).map((_, idx) => (
        <div key={idx} className="amber-panel p-4">
          <div className="flex items-center justify-between">
            <SkeletonBlock className="h-3 w-24" />
            <SkeletonBlock className="h-8 w-8 rounded-lg" />
          </div>
          <SkeletonBlock className="mt-3 h-7 w-20" />
          <SkeletonBlock className="mt-2.5 h-3 w-40" />
        </div>
      ))}
    </div>
  );
}

interface EmptyStateProps {
  title: string;
  description: string;
  action?: ReactNode;
}

export function EmptyState({ title, description, action }: EmptyStateProps) {
  return (
    <div className="amber-panel flex flex-col items-center justify-center px-6 py-10 text-center">
      <span className="mb-3 flex h-11 w-11 items-center justify-center rounded-full border border-line/80 bg-white/[0.03] text-ink-faint shadow-[inset_0_1px_0_rgba(255,241,226,0.06)]">
        <Inbox aria-hidden="true" className="h-5 w-5" strokeWidth={1.6} />
      </span>
      <p className="font-display text-[15px] font-semibold text-ink">{title}</p>
      <p className="mt-1.5 max-w-md text-xs leading-5 text-ink-muted">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

interface ErrorBannerProps {
  title?: string;
  message: string;
  onRetry?: () => void;
}

export function ErrorBanner({
  title = 'Telemetry Request Error',
  message,
  onRetry,
}: ErrorBannerProps) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-crimson/35 bg-[linear-gradient(135deg,rgba(255,77,109,0.14),rgba(255,107,94,0.05))] px-4 py-3 text-xs text-[#ffd9da] shadow-[0_18px_44px_-32px_rgba(255,77,109,0.65)]"
    >
      <div className="flex items-start gap-2">
        <AlertTriangle
          aria-hidden="true"
          className="mt-0.5 h-4 w-4 shrink-0 text-crimson"
          strokeWidth={1.9}
        />
        <span className="leading-5">
          <strong className="font-semibold text-ink">{title}:</strong> {message}
        </span>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1.5 rounded-full border border-crimson/40 bg-white/[0.04] px-3 py-1 font-medium text-ink transition-[background-color,border-color,translate] duration-300 ease-out-expo hover:-translate-y-0.5 hover:border-crimson/70 hover:bg-crimson/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sun"
        >
          <RefreshCw aria-hidden="true" className="h-3 w-3" />
          <span>Retry</span>
        </button>
      )}
    </div>
  );
}
