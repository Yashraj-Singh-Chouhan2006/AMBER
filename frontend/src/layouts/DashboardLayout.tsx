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
  return (
    <div className="dashboard-shell relative flex min-h-screen flex-col text-ink">
      {/* Subtle Smoldering Forest Atmospheric Backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      >
        <img
          src="/images/amber-s2-plate.jpg"
          alt=""
          className="h-full w-full object-cover opacity-[0.14] saturate-75"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#121110]/80 via-[#121110]/70 to-[#121110]/95" />
      </div>

      <Sidebar
        activePage={activePage}
        onNavigate={onNavigate}
        health={health}
        onRefresh={onRefresh}
        loading={loading}
      />

      <main className="relative z-10 flex min-w-0 flex-1 flex-col">
        {/* Editorial Page Title Strip */}
        <header className="border-b border-[#EDE3DA]/12 bg-[#121110]/45 backdrop-blur-sm">
          <div className="mx-auto flex max-w-[1680px] flex-wrap items-end justify-between gap-4 px-5 py-4 lg:px-8">
            <div>
              <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#C5794B]">
                India Wildfire &amp; Thermal Intelligence
              </span>
              <h1 className="font-display mt-1 text-2xl font-semibold uppercase leading-tight tracking-[-0.01em] text-[#EDE3DA] sm:text-[1.75rem]">
                {PAGE_TITLES[activePage]}
              </h1>
            </div>

            <div className="flex items-center gap-3 font-mono text-[10px] uppercase tracking-[0.16em] text-[#847469]">
              <span className="border border-[#5D3827] bg-[#1F1815]/90 px-3 py-1 text-[#C5794B]">
                Phase 1 · Satellite Intelligence
              </span>
            </div>
          </div>
        </header>

        <div className="mx-auto w-full max-w-[1680px] flex-1 space-y-5 p-5 lg:p-8">
          {error && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 border border-crimson/40 bg-[#1F1212]/90 px-4 py-3 text-xs text-[#ffd9da]"
            >
              <span className="flex items-start gap-2">
                <span
                  aria-hidden="true"
                  className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-crimson"
                />
                <span>Backend connection error: {error}</span>
              </span>
              <button
                type="button"
                onClick={onRefresh}
                className="border border-crimson/40 bg-[#121110] px-3 py-1 font-mono text-[11px] uppercase tracking-[0.12em] text-ink transition hover:border-crimson/80"
              >
                Retry
              </button>
            </div>
          )}
          <div key={activePage} className="dashboard-page-enter space-y-5">
            {children}
          </div>
        </div>
      </main>
    </div>
  );
}
