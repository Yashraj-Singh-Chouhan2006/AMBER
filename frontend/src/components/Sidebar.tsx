import { Flame, LayoutDashboard, MapPin, RefreshCw } from 'lucide-react';
import type { HealthStatus } from '../types/amber';

export type NavPage = 'overview' | 'monitoring';

interface SidebarProps {
  activePage: NavPage;
  onNavigate: (page: NavPage) => void;
  health: HealthStatus | null;
  onRefresh: () => void;
  loading: boolean;
}

export function Sidebar({
  activePage,
  onNavigate,
  health,
  onRefresh,
  loading,
}: SidebarProps) {
  const navItems: { id: NavPage; label: string; icon: typeof LayoutDashboard }[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'monitoring', label: 'Incident Monitoring', icon: MapPin },
  ];

  return (
    <aside className="flex w-full flex-col border-b border-slate-800 bg-slate-900/90 lg:w-64 lg:shrink-0 lg:border-r lg:border-b-0">
      <div className="flex items-center gap-3 border-b border-slate-800 px-5 py-4">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-500/15 text-amber-400 ring-1 ring-amber-500/30">
          <Flame className="h-5 w-5" />
        </div>
        <div>
          <div className="text-sm font-semibold tracking-wide text-slate-100">AMBER</div>
          <div className="text-xs text-slate-400">Fire Intelligence v0.1</div>
        </div>
      </div>

      <nav className="flex flex-row gap-1 p-3 lg:flex-1 lg:flex-col">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activePage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-slate-800 text-amber-400'
                  : 'text-slate-300 hover:bg-slate-800/60 hover:text-slate-100'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="hidden border-t border-slate-800 p-4 text-xs lg:block">
        <div className="mb-2 flex items-center justify-between text-slate-400">
          <span>API Status</span>
          <span
            className={`inline-flex items-center gap-1.5 font-medium ${
              health?.status === 'ok' ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                health?.status === 'ok' ? 'bg-emerald-400' : 'bg-rose-400'
              }`}
            />
            {health?.status === 'ok' ? 'Connected' : 'Offline'}
          </span>
        </div>
        <div className="mb-3 text-[11px] text-slate-500">
          DB: {health?.database ?? 'Unavailable'}
        </div>
        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="flex w-full items-center justify-center gap-2 rounded-md border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Sync Telemetry</span>
        </button>
      </div>
    </aside>
  );
}
