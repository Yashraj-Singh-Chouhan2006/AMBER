import type { ReactNode } from 'react';
import { Sidebar, type NavPage } from '../components/Sidebar';
import type { HealthStatus } from '../types/amber';

interface DashboardLayoutProps {
  activePage: NavPage;
  onNavigate: (page: NavPage) => void;
  health: HealthStatus | null;
  onRefresh: () => void;
  loading: boolean;
  error: string | null;
  children: ReactNode;
}

const PAGE_TITLES: Record<NavPage, string> = {
  overview: 'Overview',
  monitoring: 'Incident Monitoring & Geospatial Map',
  satellite: 'Satellite Intelligence & FIRMS Ingestion',
  detections: 'Detection Events',
  alerts: 'Alerts & Response',
  cv: 'Computer Vision Detection',
  live: 'Live Camera Monitoring',
  correlation: 'Satellite–Camera Evidence Correlation',
};

export function DashboardLayout({
  activePage,
  onNavigate,
  health,
  onRefresh,
  loading,
  error,
  children,
}: DashboardLayoutProps) {
  const isHealthy = health?.status === 'ok';

  return (
    <div className="dashboard-shell relative flex min-h-screen flex-col text-ink lg:flex-row">
      <div
        aria-hidden="true"
        className="dashboard-contours pointer-events-none fixed inset-0 z-0"
      />

      <Sidebar
        activePage={activePage}
        onNavigate={onNavigate}
        health={health}
        onRefresh={onRefresh}
        loading={loading}
      />
      <main className="relative z-10 flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 border-b border-[#F97316]/20 bg-[#090604]/90 px-4 py-3 backdrop-blur-xl sm:px-6 lg:px-7 lg:py-3.5">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-[#F97316]/60 to-transparent"
          />
          <div className="flex min-w-0 flex-col gap-0.5 sm:flex-row sm:flex-wrap sm:items-baseline sm:gap-x-3">
            <h1 className="font-display text-lg font-semibold leading-tight tracking-[-0.015em] text-ink sm:text-xl">
              {PAGE_TITLES[activePage]}
            </h1>
            <span className="font-mono text-[9.5px] uppercase tracking-[0.16em] text-ink-faint sm:text-[10px]">
              India Wildfire & Thermal Intelligence
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[10px] ${
                isHealthy
                  ? 'border-mint/30 bg-mint/[0.08] text-mint'
                  : 'border-crimson/30 bg-crimson/[0.08] text-crimson'
              }`}
            >
              <span
                aria-hidden="true"
                className={`dash-live-dot h-1.5 w-1.5 rounded-full ${
                  isHealthy
                    ? 'bg-mint shadow-[0_0_8px_rgba(118,215,190,0.85)]'
                    : 'bg-crimson shadow-[0_0_8px_rgba(255,77,109,0.85)]'
                }`}
              />
              DB: {isHealthy ? 'healthy' : 'offline'}
            </span>
            <div className="rounded-full border border-[#FF9E5E]/45 bg-[radial-gradient(ellipse_at_50%_100%,rgba(249,115,22,0.22),rgba(18,11,7,0.92))] px-2.5 py-1 font-mono text-[10px] font-medium text-[#FFBA84] shadow-[inset_0_1px_0_rgba(255,224,196,0.12)]">
              Phase 1 · Satellite Intelligence
            </div>
          </div>
        </header>

        <div className="mx-auto w-full max-w-[1600px] flex-1 space-y-4 p-4 sm:p-5 lg:p-6 xl:p-7">
          {error && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-crimson/35 bg-[linear-gradient(135deg,rgba(255,77,109,0.14),rgba(255,107,94,0.05))] px-4 py-3 text-xs text-[#ffd9da] shadow-[0_18px_44px_-30px_rgba(255,77,109,0.6)]"
            >
              <span className="flex items-start gap-2">
                <span
                  aria-hidden="true"
                  className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-crimson shadow-[0_0_8px_rgba(255,77,109,0.85)]"
                />
                <span>Backend connection error: {error}</span>
              </span>
              <button
                type="button"
                onClick={onRefresh}
                className="rounded-full border border-crimson/40 bg-white/[0.04] px-3 py-1 font-medium text-ink transition-[background-color,border-color,translate] duration-300 ease-out-expo hover:-translate-y-0.5 hover:border-crimson/70 hover:bg-crimson/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sun"
              >
                Retry
              </button>
            </div>
          )}
          <div key={activePage} className="dashboard-page-enter space-y-4">
            {children}
          </div>
        </div>
      </main>
    </div>
  );
}
