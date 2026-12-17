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

  const hasSubFilters = Boolean(filters.date || filters.confidence);
  const isTruncated =
    displayedCount >= SATELLITE_DISPLAY_LIMIT &&
    (hasSubFilters || matchingTotal > displayedCount);

  return (
    <div
      data-testid="satellite-limit-notice"
      className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-4 py-2.5 text-xs ${
        isTruncated
          ? 'border-amber-500/40 bg-amber-500/10 text-amber-200'
          : 'border-slate-800 bg-slate-900/60 text-slate-300'
      }`}
    >
      <div className="flex items-center gap-2">
        <Info className="h-4 w-4 shrink-0 text-amber-400" />
        <span>
          Displaying <strong>{displayedCount}</strong> of{' '}
          <strong>{hasSubFilters ? `${matchingTotal} (${scopeLabel} total)` : matchingTotal}</strong>{' '}
          satellite observations ({scopeLabel}, max {SATELLITE_DISPLAY_LIMIT} per map view).
        </span>
      </div>
      {isTruncated && (
        <span className="font-medium text-amber-300">
          Results truncated at {SATELLITE_DISPLAY_LIMIT} records — narrow by date or confidence to
          inspect remaining observations.
        </span>
      )}
    </div>
  );
}
