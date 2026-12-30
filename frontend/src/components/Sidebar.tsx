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
    label: 'Intelligence',
    items: [
      { id: 'overview', label: 'Overview', icon: LayoutDashboard },
      { id: 'monitoring', label: 'Incident Monitoring', icon: MapPin },
      { id: 'satellite', label: 'Satellite Intelligence', icon: Satellite },
      { id: 'detections', label: 'Detection Events', icon: Radio },
    ],
  },
  {
    label: 'Response',
    items: [
      { id: 'alerts', label: 'Alerts & Response', icon: ShieldAlert },
      { id: 'cv', label: 'CV Detection', icon: Camera },
      { id: 'live', label: 'Live Monitoring', icon: Radio },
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
    <aside className="relative z-20 flex w-full shrink-0 flex-col border-b border-[#F97316]/20 bg-[#0B0705]/95 backdrop-blur-xl lg:sticky lg:top-0 lg:h-screen lg:w-[15.5rem] lg:border-b-0 lg:border-r lg:border-[#F97316]/20 xl:w-[16.5rem]">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 hidden h-44 bg-[radial-gradient(ellipse_at_25%_0%,rgba(249,115,22,0.22),transparent_68%)] lg:block"
      />

      <div className="relative flex items-center justify-between gap-3 border-b border-line/60 px-4 py-3 sm:px-5 lg:px-5 lg:py-5">
        <div className="flex min-w-0 items-center gap-2.5">
          <BrandMark />
          <span className="mt-0.5 hidden rounded-md border border-line/80 bg-white/[0.04] px-1.5 py-0.5 font-mono text-[9px] font-medium tracking-[0.14em] text-ink-faint sm:inline-block">
            IN-OPS
          </span>
        </div>
        <span
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-0.5 font-mono text-[9.5px] font-medium lg:hidden ${
            isHealthy
              ? 'border-mint/30 bg-mint/[0.08] text-mint'
              : 'border-crimson/30 bg-crimson/[0.08] text-crimson'
          }`}
        >
          <span
            aria-hidden="true"
            className={`h-1.5 w-1.5 rounded-full ${
              isHealthy
                ? 'bg-mint shadow-[0_0_8px_rgba(118,215,190,0.8)]'
                : 'bg-crimson shadow-[0_0_8px_rgba(255,77,109,0.8)]'
            }`}
          />
          {isHealthy ? 'Online' : 'Offline'}
        </span>
      </div>

      <nav
        aria-label="Dashboard sections"
        className="dashboard-nav-rail flex flex-row items-center gap-1 overflow-x-auto px-3 py-2.5 lg:relative lg:flex-1 lg:flex-col lg:items-stretch lg:gap-0 lg:overflow-visible lg:px-3.5 lg:py-5"
      >
        {NAV_GROUPS.map((group, groupIndex) => (
          <div
            key={group.label}
            role="group"
            aria-label={group.label}
            className={`flex shrink-0 flex-row items-center gap-1 lg:flex-col lg:items-stretch lg:gap-0.5 ${
              groupIndex > 0
                ? 'ml-1.5 border-l border-line/60 pl-2.5 lg:ml-0 lg:mt-4 lg:border-l-0 lg:border-t lg:border-line/50 lg:pl-0 lg:pt-4'
                : ''
            }`}
          >
            <span className="hidden px-3 pb-1.5 font-mono text-[9.5px] font-semibold uppercase tracking-[0.2em] text-ink-faint/85 lg:block">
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
                  className={`group relative flex shrink-0 items-center gap-2.5 whitespace-nowrap rounded-xl border px-3 py-2 text-left text-[12.5px] font-medium transition-[background-color,border-color,color,box-shadow,translate] duration-300 ease-out-expo focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sun lg:w-full lg:py-2.5 lg:text-[13px] ${
                    isActive
                      ? 'border-[#C5794B]/45 border-[#FF9E5E]/65 bg-[radial-gradient(ellipse_90%_120%_at_90%_50%,rgba(249,115,22,0.28),rgba(20,11,6,0.92)_72%)] text-[#FFF8F3] shadow-[0_10px_28px_-14px_rgba(249,115,22,0.65),inset_0_1px_0_rgba(255,224,196,0.22)]'
                      : 'border-transparent text-ink-muted hover:border-[#F97316]/25 hover:bg-[#160D08] hover:text-ink lg:hover:translate-x-0.5'
                  }`}
                >
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-y-1.5 left-0 hidden w-[3px] rounded-full bg-gradient-to-b from-[#FFBA84] via-[#F97316] to-[#C2410C] shadow-[0_0_10px_rgba(249,115,22,0.9)] lg:block"
                    />
                  )}
                  <Icon
                    aria-hidden="true"
                    className={`h-4 w-4 shrink-0 transition-colors duration-300 ${
                      isActive ? 'text-[#FF9E5E]' : 'text-ink-faint group-hover:text-[#FF9E5E]'
                    }`}
                  />
                  <span>{item.label}</span>
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="ml-auto hidden h-1.5 w-1.5 rounded-full bg-[#FF9E5E] shadow-[0_0_8px_rgba(249,115,22,0.95)] lg:block"
                    />
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      <div className="relative hidden border-t border-[#F97316]/20 p-3.5 lg:block">
        <div className="rounded-xl border border-[#F97316]/22 bg-[#120B07]/95 p-3 shadow-[inset_0_1px_0_rgba(255,224,196,0.06)]">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[9.5px] uppercase tracking-[0.18em] text-ink-faint">
              API Link
            </span>
            <span
              className={`inline-flex items-center gap-1.5 text-[11px] font-medium ${
                isHealthy ? 'text-mint' : 'text-crimson'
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
              {isHealthy ? 'Connected' : 'Offline'}
            </span>
          </div>
          <div className="mt-1.5 truncate font-mono text-[10px] text-ink-faint">
            DB: {health?.database ?? 'Unavailable'}
          </div>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="group mt-2.5 flex w-full items-center justify-center gap-2 rounded-full border border-[#FFBA84]/65 bg-gradient-to-r from-[#FF9D5C] via-[#F97316] to-[#C2410C] px-3 py-2 text-xs font-semibold text-[#FFF8F3] shadow-[0_10px_26px_-10px_rgba(249,115,22,0.75),inset_0_1px_0_rgba(255,238,220,0.45)] transition-[translate,filter,box-shadow] duration-300 ease-out-expo hover:-translate-y-0.5 hover:brightness-110 active:translate-y-0 active:scale-[0.985] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sun disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0"
        >
          <RefreshCw
            aria-hidden="true"
            className={`h-3.5 w-3.5 transition-transform duration-500 ${loading ? 'animate-spin' : 'group-hover:rotate-90'}`}
          />
          <span>Sync Telemetry</span>
        </button>
      </div>
    </aside>
  );
}
