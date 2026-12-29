import {
  Camera,
  Flame,
  GitMerge,
  LayoutDashboard,
  MapPin,
  Radio,
  RefreshCw,
  Satellite,
  ShieldAlert,
} from 'lucide-react';
import type { HealthStatus } from '../types/amber';

export type NavPage =
  | 'overview'
  | 'monitoring'
  | 'satellite'
  | 'detections'
  | 'alerts'
  | 'cv'
  | 'live'
  | 'correlation';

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
    { id: 'satellite', label: 'Satellite Intelligence', icon: Satellite },
    { id: 'detections', label: 'Detection Events', icon: Radio },
    { id: 'alerts', label: 'Alerts & Response', icon: ShieldAlert },
    { id: 'cv', label: 'CV Detection', icon: Camera },
    { id: 'live', label: 'Live Monitoring', icon: Radio },
    { id: 'correlation', label: 'Evidence Correlation', icon: GitMerge },
  ];

  const isHealthy = health?.status === 'ok';

  return (
    <aside className="flex w-full flex-col border-b border-[#253241] bg-[#101720] lg:w-60 lg:shrink-0 lg:border-r lg:border-b-0">
      <div className="flex items-center gap-3 border-b border-[#253241] px-4 py-3.5">
        <div className="flex h-8 w-8 items-center justify-center rounded-md bg-[#2C200B] text-[#E7A93B] ring-1 ring-[#E7A93B]/35">
          <Flame className="h-4 w-4" />
        </div>
        <div>
          <div className="flex items-center gap-2">
            <span className="font-display text-sm font-bold tracking-wider text-[#EDF2F7]">
              AMBER
            </span>
            <span className="rounded bg-[#17212D] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#8998A9] ring-1 ring-[#253241]">
              IN-OPS
            </span>
          </div>
          <div className="text-[11px] text-[#8998A9]">Fire Intelligence</div>
        </div>
      </div>

      <nav className="flex flex-row flex-wrap gap-1 p-2.5 lg:flex-1 lg:flex-col lg:flex-nowrap">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activePage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`flex items-center gap-2.5 rounded-md px-3 py-2 text-[13px] font-medium transition-colors ${
                isActive
                  ? 'border border-[#E7A93B]/30 bg-[#17212D] text-[#E7A93B]'
                  : 'border border-transparent text-[#8998A9] hover:bg-[#141C26] hover:text-[#EDF2F7]'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="hidden border-t border-[#253241] p-3.5 text-xs lg:block">
        <div className="mb-2.5 rounded-md border border-[#253241] bg-[#141C26] p-2.5">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
              API Link
            </span>
            <span
              className={`inline-flex items-center gap-1.5 text-[11px] font-medium ${
                isHealthy ? 'text-[#45C99A]' : 'text-[#EF6262]'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  isHealthy ? 'bg-[#45C99A]' : 'bg-[#EF6262]'
                }`}
              />
              {isHealthy ? 'Connected' : 'Offline'}
            </span>
          </div>
          <div className="mt-1 font-mono text-[10px] text-[#8998A9]">
            DB: {health?.database ?? 'Unavailable'}
          </div>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="flex w-full items-center justify-center gap-2 rounded-md border border-[#334457] bg-[#17212D] px-3 py-1.5 text-xs font-medium text-[#EDF2F7] transition-colors hover:border-[#E7A93B]/50 hover:text-[#E7A93B] disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Sync Telemetry</span>
        </button>
      </div>
    </aside>
  );
}
