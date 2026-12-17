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
  return (
    <div className="flex min-h-screen flex-col bg-slate-950 text-slate-100 lg:flex-row">
      <Sidebar
        activePage={activePage}
        onNavigate={onNavigate}
        health={health}
        onRefresh={onRefresh}
        loading={loading}
      />
      <main className="flex-1 overflow-y-auto">
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-950/90 px-6 py-3.5">
          <div>
            <h1 className="text-base font-semibold text-slate-100">
              {activePage === 'overview'
                ? 'Operational Overview'
                : 'Incident Monitoring & Geospatial Map'}
            </h1>
            <p className="text-xs text-slate-400">
              Multi-Source Fire Detection & Early Warning Platform · India Focus
            </p>
          </div>
          <div className="rounded border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[11px] font-medium text-amber-300">
            Phase 1 · Satellite Intelligence
          </div>
        </header>

        <div className="space-y-6 p-6">
          {error && (
            <div className="flex items-center justify-between rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
              <span>Backend connection error: {error}</span>
              <button
                type="button"
                onClick={onRefresh}
                className="rounded border border-rose-400/40 px-2.5 py-1 font-medium hover:bg-rose-500/20"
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
