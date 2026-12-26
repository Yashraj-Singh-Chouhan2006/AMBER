import { Satellite } from 'lucide-react';
import { AlertPanel } from '../components/AlertPanel';
import { IncidentMap } from '../components/IncidentMap';
import { IncidentTable } from '../components/IncidentTable';
import { SatelliteLimitNotice } from '../components/SatelliteLimitNotice';
import { SummaryCards } from '../components/SummaryCards';
import type { SatelliteFilterState } from '../hooks/useAmberDashboard';
import type {
  AlertItem,
  CameraDetectionRecord,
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
  cameraDetections?: CameraDetectionRecord[];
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
  cameraDetections = [],
  alerts,
  satelliteObservations,
  satelliteStats,
  satelliteFilters,
  loading,
}: OverviewPageProps) {
  if (loading && !summary) {
    return (
      <div className="rounded-md border border-[#253241] bg-[#141C26] p-8 text-center text-sm text-[#8998A9]">
        Loading AMBER operational telemetry...
      </div>
    );
  }

  const indiaShare =
    satelliteStats && satelliteStats.total_observations > 0
      ? Math.round((satelliteStats.india_observations / satelliteStats.total_observations) * 100)
      : 0;

  return (
    <div className="space-y-4">
      <SummaryCards summary={summary} />

      {satelliteStats && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-md border border-[#253241] bg-[#141C26] px-4 py-3 text-xs">
          <div className="flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#E7A93B]">
            <Satellite className="h-3.5 w-3.5" />
            <span>VIIRS Telemetry</span>
          </div>

          <div className="flex flex-wrap items-center gap-5 font-mono tabular-nums">
            <div className="flex items-center gap-2.5">
              <span className="text-[#8998A9]">Total</span>
              <span className="font-semibold text-[#EDF2F7]">
                {satelliteStats.total_observations.toLocaleString()}
              </span>
              <div className="h-1.5 w-16 overflow-hidden rounded-full bg-[#253241]">
                <div
                  className="h-full rounded-full bg-[#45C99A]"
                  style={{ width: `${indiaShare}%` }}
                />
              </div>
              <span className="text-[#45C99A]">
                IN {satelliteStats.india_observations.toLocaleString()}
              </span>
              <span className="text-[#8998A9]">
                · EXT {satelliteStats.outside_india_observations.toLocaleString()}
              </span>
            </div>

            <div className="hidden h-4 w-px bg-[#253241] sm:block" />

            <div className="flex items-center gap-3">
              <span>
                <span className="text-[#8998A9]">Avg FRP </span>
                <span className="text-[#E7A93B]">
                  {satelliteStats.avg_frp_mw !== null
                    ? `${satelliteStats.avg_frp_mw.toFixed(2)} MW`
                    : '—'}
                </span>
              </span>
              <span>
                <span className="text-[#8998A9]">Max FRP </span>
                <span className="text-[#EF6262]">
                  {satelliteStats.max_frp_mw !== null
                    ? `${satelliteStats.max_frp_mw.toFixed(2)} MW`
                    : '—'}
                </span>
              </span>
            </div>

            <div className="hidden h-4 w-px bg-[#253241] md:block" />

            <div className="flex items-center gap-2">
              <span className="text-[#8998A9]">Conf:</span>
              <span className="text-[#45C99A]">
                High {(satelliteStats.confidence_breakdown.high ?? 0).toLocaleString()}
              </span>
              <span className="text-[#EDF2F7]">
                Nom {(satelliteStats.confidence_breakdown.nominal ?? 0).toLocaleString()}
              </span>
              <span className="text-[#8998A9]">
                Low {(satelliteStats.confidence_breakdown.low ?? 0).toLocaleString()}
              </span>
            </div>
          </div>
        </div>
      )}

      <SatelliteLimitNotice
        displayedCount={satelliteObservations.length}
        stats={satelliteStats}
        filters={satelliteFilters}
      />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <IncidentMap
            incidents={incidents}
            detections={detections}
            cameraDetections={cameraDetections}
            satelliteObservations={satelliteObservations}
            heightClass="h-[430px]"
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
