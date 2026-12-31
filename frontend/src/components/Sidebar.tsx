import {
  Camera,
  GitMerge,
  LayoutDashboard,
  MapPin,
  Radio,
  RefreshCw,
  Satellite,
  ShieldAlert,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { HealthStatus } from '../types/amber';
import { BrandMark } from './ui/BrandMark';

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

interface NavItem {
  id: NavPage;
  label: string;
  icon: LucideIcon;
}

interface NavGroup {
  label: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Monitor',
    items: [
      { id: 'overview', label: 'Overview', icon: LayoutDashboard },
      { id: 'monitoring', label: 'Incident Monitoring', icon: MapPin },
      { id: 'alerts', label: 'Alerts & Response', icon: ShieldAlert },
    ],
  },
  {
    label: 'Sources',
    items: [
      { id: 'satellite', label: 'Satellite Intelligence', icon: Satellite },
      { id: 'cv', label: 'CV Detection', icon: Camera },
      { id: 'live', label: 'Live Monitoring', icon: Radio },
    ],
  },
  {
    label: 'Analysis',
    items: [
      { id: 'detections', label: 'Detection Events', icon: Radio },
      { id: 'correlation', label: 'Evidence Correlation', icon: GitMerge },
    ],
  },
];

export function Sidebar({
  activePage,
  onNavigate,
  health,
  onRefresh,
  loading,
}: SidebarProps) {
  const isHealthy = health?.status === 'ok';

  return (
    <aside className="relative z-20 flex w-full shrink-0 flex-col border-b border-[#EDE3DA]/10 bg-[#141110]/95 backdrop-blur-xl lg:sticky lg:top-0 lg:h-screen lg:w-60 lg:border-b-0 lg:border-r lg:border-[#EDE3DA]/10">
      {/* Brand Header */}
      <div className="flex items-center justify-between gap-3 px-5 py-4 lg:py-5">
        <BrandMark />
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-mono text-[10px] lg:hidden ${
            isHealthy
              ? 'border-mint/30 bg-mint/10 text-mint'
              : 'border-crimson/30 bg-crimson/10 text-crimson'
          }`}
        >
          <span
            aria-hidden="true"
            className={`h-1.5 w-1.5 rounded-full ${isHealthy ? 'bg-mint' : 'bg-crimson'}`}
          />
          {isHealthy ? 'Online' : 'Offline'}
        </span>
      </div>

      {/* Grouped Navigation */}
      <nav
        aria-label="Dashboard sections"
        className="dashboard-nav-rail flex flex-row items-center gap-1 overflow-x-auto px-3 pb-3 lg:flex-1 lg:flex-col lg:items-stretch lg:gap-5 lg:overflow-y-auto lg:px-3.5 lg:py-2"
      >
        {NAV_GROUPS.map((group) => (
          <div
            key={group.label}
            role="group"
            aria-label={group.label}
            className="flex shrink-0 flex-row items-center gap-1 lg:flex-col lg:items-stretch lg:gap-0.5"
          >
            <span className="hidden px-3 pb-1.5 text-[11px] font-medium tracking-wide text-[#847469] lg:block">
              {group.label}
            </span>
            {group.items.map((item) => {
              const Icon = item.icon;
              const isActive = activePage === item.id;

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`group flex shrink-0 items-center gap-2.5 whitespace-nowrap rounded-lg border px-3 py-2 text-left text-[13px] font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sun lg:w-full ${
                    isActive
                      ? 'border-[#C5794B]/45 bg-[#C5794B]/14 text-[#EDE3DA]'
                      : 'border-transparent text-[#B8A99D] hover:bg-[#EDE3DA]/[0.05] hover:text-[#EDE3DA]'
                  }`}
                >
                  <Icon
                    aria-hidden="true"
                    className={`h-4 w-4 shrink-0 transition-colors ${
                      isActive ? 'text-[#C5794B]' : 'text-[#847469] group-hover:text-[#EDE3DA]'
                    }`}
                  />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Clean Footer Status + Sync */}
      <div className="hidden border-t border-[#EDE3DA]/10 p-3.5 lg:block">
        <div className="mb-2.5 flex items-center justify-between px-1 text-xs">
          <span className="text-[#847469]">System</span>
          <span
            className={`inline-flex items-center gap-1.5 font-medium ${
              isHealthy ? 'text-mint' : 'text-crimson'
            }`}
          >
            <span
              aria-hidden="true"
              className={`h-1.5 w-1.5 rounded-full ${isHealthy ? 'bg-mint' : 'bg-crimson'}`}
            />
            {isHealthy ? 'Connected' : 'Offline'}
          </span>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#EDE3DA]/14 bg-[#1D1714] px-3 py-2 text-xs font-medium text-[#EDE3DA] transition hover:border-[#C5794B]/60 hover:bg-[#261D19] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <RefreshCw
            aria-hidden="true"
            className={`h-3.5 w-3.5 text-[#C5794B] ${loading ? 'animate-spin' : ''}`}
          />
          <span>Sync Telemetry</span>
        </button>
      </div>
    </aside>
  );
}
