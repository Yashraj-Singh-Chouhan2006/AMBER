import { Info } from 'lucide-react';
import { SATELLITE_DISPLAY_LIMIT, type SatelliteFilterState } from '../hooks/useAmberDashboard';
import type { SatelliteStats } from '../types/amber';

interface SatelliteLimitNoticeProps {
  displayedCount: number;
  stats: SatelliteStats | null;
  filters: SatelliteFilterState;
}

export function SatelliteLimitNotice({
  displayedCount,
  stats,
  filters,
}: SatelliteLimitNoticeProps) {
  if (!stats) return null;

  let matchingTotal = stats.total_observations;
  let scopeLabel = 'South Asia';
  if (filters.withinIndia === true) {
    matchingTotal = stats.india_observations;
    scopeLabel = 'India polygon';
  } else if (filters.withinIndia === false) {
    matchingTotal = stats.outside_india_observations;
    scopeLabel = 'outside India';
  }

  const effectiveLimit = filters.limit ?? SATELLITE_DISPLAY_LIMIT;
  const hasSubFilters = Boolean(
    filters.date || filters.confidence || filters.minFrp || filters.minLat !== undefined,
  );
  const isTruncated =
    displayedCount >= effectiveLimit && (hasSubFilters || matchingTotal > displayedCount);

  return (
    <div
      data-testid="satellite-limit-notice"
      className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-2.5 text-xs leading-5 ${
        isTruncated
          ? 'border-gold/35 bg-gold/[0.08] text-sun'
          : 'border-line/70 bg-[#170c24]/70 text-ink-muted'
      }`}
    >
      <div className="flex items-start gap-2">
        <Info
          aria-hidden="true"
          className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${isTruncated ? 'text-gold' : 'text-ink-faint'}`}
        />
        <span>
          Displaying <strong className="font-mono text-ink">{displayedCount}</strong> of{' '}
          <strong className="font-mono text-ink">
            {hasSubFilters ? `${matchingTotal} (${scopeLabel} total)` : matchingTotal}
          </strong>{' '}
          satellite observations ({scopeLabel}, max {effectiveLimit} per map view).
        </span>
      </div>
      {isTruncated && (
        <span className="font-mono text-[10.5px] font-medium leading-4 text-gold">
          Results truncated at {effectiveLimit} records — narrow by date, confidence, or FRP to
          inspect remaining observations.
        </span>
      )}
    </div>
  );
}
