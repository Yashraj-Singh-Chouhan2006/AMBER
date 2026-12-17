import { AlertPanel } from '../components/AlertPanel';
import { IncidentMap } from '../components/IncidentMap';
import { IncidentTable } from '../components/IncidentTable';
import { SatelliteLimitNotice } from '../components/SatelliteLimitNotice';
import { SummaryCards } from '../components/SummaryCards';
import type { SatelliteFilterState } from '../hooks/useAmberDashboard';
import type {
  AlertItem,
  DashboardSummary,
  DetectionEvent,
  Incident,
  SatelliteObservation,
  SatelliteStats,
} from '../types/amber';

interface OverviewPageProps {
  summary: DashboardSummary | null;
  incidents: Incident[];
  detections: DetectionEvent[];
  alerts: AlertItem[];
  satelliteObservations: SatelliteObservation[];
  satelliteStats: SatelliteStats | null;
  satelliteFilters: SatelliteFilterState;
  loading: boolean;
}

export function OverviewPage({
  summary,
  incidents,
  detections,
  alerts,
  satelliteObservations,
  satelliteStats,
  satelliteFilters,
  loading,
}: OverviewPageProps) {
  if (loading && !summary) {
    return (
      <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-8 text-center text-sm text-slate-400">
        Loading AMBER operational telemetry...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <SummaryCards summary={summary} />

      {satelliteStats && (
        <div className="grid grid-cols-1 gap-4 rounded-lg border border-slate-800 bg-slate-900/70 p-4 text-xs sm:grid-cols-4">
          <div>
            <div className="text-slate-400">Actual VIIRS Observations</div>
            <div className="mt-1 text-lg font-semibold text-amber-300">
              {satelliteStats.total_observations}
            </div>
            <div className="text-[11px] text-slate-500">South Asia total</div>
          </div>
          <div>
            <div className="text-slate-400">Inside India Polygon</div>
            <div className="mt-1 text-lg font-semibold text-emerald-300">
              {satelliteStats.india_observations}
            </div>
            <div className="text-[11px] text-slate-500">
              Outside India: {satelliteStats.outside_india_observations}
            </div>
          </div>
          <div>
            <div className="text-slate-400">FRP (Avg / Max)</div>
            <div className="mt-1 text-lg font-semibold text-slate-100">
              {satelliteStats.avg_frp_mw !== null
                ? `${satelliteStats.avg_frp_mw.toFixed(2)} / ${satelliteStats.max_frp_mw?.toFixed(2)} MW`
                : '—'}
            </div>
            <div className="text-[11px] text-slate-500">NOAA-21 VIIRS 375m</div>
          </div>
          <div>
            <div className="text-slate-400">Confidence (H / N / L)</div>
            <div className="mt-1 text-lg font-semibold text-slate-100">
              {satelliteStats.confidence_breakdown.high ?? 0} /{' '}
              {satelliteStats.confidence_breakdown.nominal ?? 0} /{' '}
              {satelliteStats.confidence_breakdown.low ?? 0}
            </div>
            <div className="text-[11px] text-slate-500">Categorical FIRMS labels</div>
          </div>
        </div>
      )}

      <SatelliteLimitNotice
        displayedCount={satelliteObservations.length}
        stats={satelliteStats}
        filters={satelliteFilters}
      />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <IncidentMap
            incidents={incidents}
            detections={detections}
            satelliteObservations={satelliteObservations}
            heightClass="h-[380px]"
          />
        </div>
        <div>
          <AlertPanel alerts={alerts} />
        </div>
      </div>

      <IncidentTable incidents={incidents.slice(0, 10)} />
    </div>
  );
}
