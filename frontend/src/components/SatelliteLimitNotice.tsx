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
      className={`flex flex-wrap items-center justify-between gap-2 rounded border px-4 py-2 text-xs ${
        isTruncated
          ? 'border-[#E7A93B]/40 bg-[#2C200B] text-[#F7D794]'
          : 'border-[#253241] bg-[#141C26] text-[#8998A9]'
      }`}
    >
      <div className="flex items-center gap-2">
        <Info className="h-3.5 w-3.5 shrink-0 text-[#E7A93B]" />
        <span>
          Displaying <strong className="font-mono text-[#EDF2F7]">{displayedCount}</strong> of{' '}
          <strong className="font-mono text-[#EDF2F7]">
            {hasSubFilters ? `${matchingTotal} (${scopeLabel} total)` : matchingTotal}
          </strong>{' '}
          satellite observations ({scopeLabel}, max {effectiveLimit} per map view).
        </span>
      </div>
      {isTruncated && (
        <span className="font-mono text-[11px] font-medium text-[#E7A93B]">
          Results truncated at {effectiveLimit} records — narrow by date, confidence, or FRP to
          inspect remaining observations.
        </span>
      )}
    </div>
  );
}
