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
    <div className="flex min-h-screen flex-col bg-[#090D13] text-[#EDF2F7] lg:flex-row">
      <Sidebar
        activePage={activePage}
        onNavigate={onNavigate}
        health={health}
        onRefresh={onRefresh}
        loading={loading}
      />
      <main className="flex-1 overflow-y-auto">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#253241] bg-[#090D13]/95 px-6 py-3">
          <div className="flex flex-wrap items-baseline gap-3">
            <h1 className="font-display text-base font-semibold tracking-tight text-[#EDF2F7]">
              {activePage === 'overview'
                ? 'Overview'
                : activePage === 'monitoring'
                  ? 'Incident Monitoring & Geospatial Map'
                  : activePage === 'satellite'
                    ? 'Satellite Intelligence & FIRMS Ingestion'
                    : activePage === 'detections'
                      ? 'Detection Events'
                      : activePage === 'alerts'
                        ? 'Alerts & Response'
                        : activePage === 'cv'
                          ? 'Computer Vision Detection'
                          : activePage === 'live'
                            ? 'Live Camera Monitoring'
                            : 'Satellite–Camera Evidence Correlation'}
            </h1>
            <span className="text-xs text-[#8998A9]">
              India Wildfire & Thermal Intelligence
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <span
              className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 font-mono text-[11px] ${
                isHealthy
                  ? 'border-[#45C99A]/30 bg-[#0B2920] text-[#45C99A]'
                  : 'border-[#EF6262]/30 bg-[#331216] text-[#EF6262]'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  isHealthy ? 'bg-[#45C99A]' : 'bg-[#EF6262]'
                }`}
              />
              DB: {isHealthy ? 'healthy' : 'offline'}
            </span>
            <div className="rounded border border-[#E7A93B]/30 bg-[#2C200B] px-2.5 py-0.5 font-mono text-[11px] font-medium text-[#F7D794]">
              Phase 1 · Satellite Intelligence
            </div>
          </div>
        </header>

        <div className="space-y-4 p-5">
          {error && (
            <div className="flex items-center justify-between rounded-md border border-[#EF6262]/40 bg-[#331216] px-4 py-2.5 text-xs text-[#FBCACA]">
              <span>Backend connection error: {error}</span>
              <button
                type="button"
                onClick={onRefresh}
                className="rounded border border-[#EF6262]/40 px-2.5 py-1 font-medium hover:bg-[#EF6262]/20"
              >
                Retry
              </button>
            </div>
          )}
          {children}
        </div>
      </main>
    </div>
  );
}
