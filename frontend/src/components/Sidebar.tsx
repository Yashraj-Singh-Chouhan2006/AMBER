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
  index: string;
  label: string;
  icon: LucideIcon;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'overview', index: '01', label: 'Overview', icon: LayoutDashboard },
  { id: 'monitoring', index: '02', label: 'Incident Monitoring', icon: MapPin },
  { id: 'satellite', index: '03', label: 'Satellite Intelligence', icon: Satellite },
  { id: 'detections', index: '04', label: 'Detection Events', icon: Radio },
  { id: 'alerts', index: '05', label: 'Alerts & Response', icon: ShieldAlert },
  { id: 'cv', index: '06', label: 'CV Detection', icon: Camera },
  { id: 'live', index: '07', label: 'Live Monitoring', icon: Radio },
  { id: 'correlation', index: '08', label: 'Evidence Correlation', icon: GitMerge },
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
    <aside className="sticky top-0 z-40 w-full border-b border-[#EDE3DA]/12 bg-[#121110]/92 backdrop-blur-xl">
      {/* Compact Primary Command Bar */}
      <div className="mx-auto flex max-w-[1680px] flex-wrap items-center justify-between gap-3 px-4 py-2 lg:px-6">
        <div className="flex items-center gap-3">
          <a
            href="/"
            title="Return to AMBER Overview"
            className="transition-opacity hover:opacity-85"
          >
            <BrandMark />
          </a>
          <a
            href="/"
            className="hidden border-l border-[#EDE3DA]/15 pl-3 font-mono text-[10px] uppercase tracking-[0.18em] text-[#847469] transition-colors hover:text-[#C5794B] sm:inline-block"
          >
            ← Overview
          </a>
        </div>

        <div className="flex items-center gap-2.5">
          <span
            className={`inline-flex items-center gap-1.5 border px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.12em] ${
              isHealthy
                ? 'border-mint/30 bg-mint/[0.06] text-mint'
                : 'border-crimson/35 bg-crimson/[0.08] text-crimson'
            }`}
          >
            <span
              aria-hidden="true"
              className={`dash-live-dot h-1.5 w-1.5 rounded-full ${
                isHealthy ? 'bg-mint' : 'bg-crimson'
              }`}
            />
            DB: {health?.database ?? (isHealthy ? 'healthy' : 'Unavailable')}
          </span>

          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="group inline-flex items-center gap-1.5 rounded-full border border-[#EDE3DA]/25 bg-[#1F1815]/90 px-3.5 py-1 font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#EDE3DA] transition hover:border-[#C5794B] hover:bg-[#C5794B] hover:text-[#121110] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RefreshCw
              aria-hidden="true"
              className={`h-3 w-3 transition-transform duration-500 ${
                loading ? 'animate-spin' : 'group-hover:rotate-90'
              }`}
            />
            <span>Sync Telemetry</span>
          </button>
        </div>
      </div>

      {/* Slim Architectural Module Rail (01 - 08) */}
      <nav
        aria-label="Dashboard sections"
        className="dashboard-nav-rail border-t border-[#EDE3DA]/10 bg-[#121110]/70"
      >
        <div className="mx-auto flex max-w-[1680px] items-center gap-0.5 overflow-x-auto px-4 py-1 lg:px-6">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activePage === item.id;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`group relative flex shrink-0 items-center gap-1.5 whitespace-nowrap border px-2.5 py-1 text-left font-mono text-[10.5px] uppercase tracking-[0.08em] transition duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sun ${
                  isActive
                    ? 'border-[#C5794B]/45 bg-[#1F1815] text-[#EDE3DA]'
                    : 'border-transparent text-[#847469] hover:border-[#EDE3DA]/15 hover:text-[#EDE3DA]'
                }`}
              >
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-[2px] bg-[#C5794B]"
                  />
                )}
                <span
                  aria-hidden="true"
                  className={`text-[9.5px] ${
                    isActive ? 'text-[#C5794B]' : 'text-[#5D3827] group-hover:text-[#C5794B]'
                  }`}
                >
                  {item.index}
                </span>
                <Icon
                  aria-hidden="true"
                  className={`h-3 w-3 shrink-0 ${
                    isActive ? 'text-[#C5794B]' : 'text-[#847469] group-hover:text-[#C5794B]'
                  }`}
                />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </aside>
  );
}
