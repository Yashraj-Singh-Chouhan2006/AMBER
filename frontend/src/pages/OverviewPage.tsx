import { Satellite } from 'lucide-react';
import { AlertPanel } from '../components/AlertPanel';
import { IncidentMap } from '../components/IncidentMap';
import { IncidentTable } from '../components/IncidentTable';
import { IoTTelemetry } from '../components/IoTTelemetry';
import { ErrorBanner, SkeletonBlock, SummaryCardsSkeleton } from '../components/Primitives';
import { SatelliteLimitNotice } from '../components/SatelliteLimitNotice';
import { SatelliteObservationInspector } from '../components/SatelliteObservationInspector';
import { SummaryCards } from '../components/SummaryCards';
import type { PartialErrors, SatelliteFilterState } from '../hooks/useAmberDashboard';
import type {
  AlertItem,
  CameraDetectionRecord,
  DashboardSummary,
  DetectionEvent,
  Incident,
  SatelliteObservation,
  SatelliteObservationDetail,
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
  selectedObservation: SatelliteObservationDetail | null;
  detailLoading: boolean;
  detailError: string | null;
  satelliteFilters: SatelliteFilterState;
  partialErrors: PartialErrors;
  loading: boolean;
  onSelectObservation: (id: string | null) => Promise<void>;
  onRetry: () => void;
}

export function OverviewPage({
  summary,
  incidents,
  detections,
  cameraDetections = [],
  alerts,
  satelliteObservations,
  satelliteStats,
  selectedObservation,
  detailLoading,
  detailError,
  satelliteFilters,
  partialErrors,
  loading,
  onSelectObservation,
  onRetry,
}: OverviewPageProps) {
  const isInitialLoading = loading && !summary && incidents.length === 0;

  if (isInitialLoading) {
    return (
      <div className="space-y-4">
        <SummaryCardsSkeleton />
        <SkeletonBlock className="h-11 w-full rounded" />
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
          <SkeletonBlock className="h-[440px] rounded xl:col-span-2" />
          <SkeletonBlock className="h-[440px] rounded" />
        </div>
        <SkeletonBlock className="h-56 w-full rounded" />
      </div>
    );
  }

  const indiaShare =
    satelliteStats && satelliteStats.total_observations > 0
      ? Math.round((satelliteStats.india_observations / satelliteStats.total_observations) * 100)
      : 0;

  const partialFailures = Object.entries(partialErrors)
    .filter(([, msg]) => Boolean(msg))
    .map(([key]) => key);

  return (
    <div className="space-y-4">
      {partialFailures.length > 0 && (
        <ErrorBanner
          title="Partial Telemetry Degraded"
          message={`Some endpoints failed to respond (${partialFailures.join(', ')}). Displaying available data.`}
          onRetry={onRetry}
        />
      )}

      <SummaryCards summary={summary} />
      {import.meta.env.DEV && import.meta.env.MODE === 'iot' && <IoTTelemetry />}

      {satelliteStats && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded border border-[#253241] bg-[#141C26] px-4 py-3 text-xs">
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
            selectedObservationId={selectedObservation?.id ?? null}
            onSelectObservation={(id) => void onSelectObservation(id)}
            heightClass="h-[440px]"
          />
        </div>
        <div className="space-y-4">
          {(selectedObservation || detailLoading || detailError) && (
            <SatelliteObservationInspector
              observation={selectedObservation}
              loading={detailLoading}
              error={detailError}
              onClose={() => void onSelectObservation(null)}
            />
          )}
          <AlertPanel alerts={alerts} />
        </div>
      </div>

      <IncidentTable incidents={incidents.slice(0, 10)} />
    </div>
  );
}
