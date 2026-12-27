import { AlertTriangle, Inbox, RefreshCw } from 'lucide-react';
import type { ReactNode } from 'react';

export function SkeletonBlock({ className = 'h-4 w-full' }: { className?: string }) {
  return <div className={`animate-pulse rounded bg-[#1E2936] ${className}`} />;
}

export function SummaryCardsSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {Array.from({ length: 4 }).map((_, idx) => (
        <div
          key={idx}
          className="rounded border border-[#253241] bg-[#141C26] p-4"
        >
          <div className="flex items-center justify-between">
            <SkeletonBlock className="h-3 w-24" />
            <SkeletonBlock className="h-3.5 w-3.5" />
          </div>
          <SkeletonBlock className="mt-3 h-7 w-20" />
          <SkeletonBlock className="mt-2 h-3 w-40" />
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
    <div className="flex flex-col items-center justify-center rounded border border-[#253241] bg-[#141C26] px-6 py-8 text-center">
      <Inbox className="mb-2.5 h-5 w-5 text-[#8998A9]" />
      <p className="font-display text-sm font-semibold text-[#EDF2F7]">{title}</p>
      <p className="mt-1 max-w-md text-xs text-[#8998A9]">{description}</p>
      {action && <div className="mt-3">{action}</div>}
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
      className="flex flex-wrap items-center justify-between gap-3 rounded border border-[#EF6262]/40 bg-[#331216] px-4 py-2.5 text-xs text-[#FBCACA]"
    >
      <div className="flex items-center gap-2">
        <AlertTriangle className="h-4 w-4 shrink-0 text-[#EF6262]" />
        <span>
          <strong className="font-semibold text-[#EDF2F7]">{title}:</strong> {message}
        </span>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1.5 rounded border border-[#EF6262]/40 bg-[#141C26] px-2.5 py-1 font-medium text-[#EDF2F7] transition-colors hover:border-[#EF6262] hover:text-[#EF6262]"
        >
          <RefreshCw className="h-3 w-3" />
          <span>Retry</span>
        </button>
      )}
    </div>
  );
}
