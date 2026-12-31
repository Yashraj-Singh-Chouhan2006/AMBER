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

  const dayCount = satelliteObservations.filter((o) => o.daynight === 'D').length;
  const nightCount = satelliteObservations.filter((o) => o.daynight === 'N').length;
  const windowMaxFrp = satelliteObservations.reduce(
    (max, o) => (o.frp > max ? o.frp : max),
    0,
  );

  return (
    <div className="space-y-3">
      {partialFailures.length > 0 && (
        <ErrorBanner
          title="Partial Telemetry Degraded"
          message={`Some endpoints failed to respond (${partialFailures.join(', ')}). Displaying available data.`}
          onRetry={onRetry}
        />
      )}

      {/* Compact Operations Telemetry Strip */}
      <SummaryCards summary={summary} />
      {import.meta.env.DEV && import.meta.env.MODE === 'iot' && <IoTTelemetry />}

      {/* Full-Height Spatial Command Workspace */}
      <div className="grid grid-cols-1 gap-3 xl:grid-cols-12">
        <div className="space-y-3 xl:col-span-8">
          <IncidentMap
            incidents={incidents}
            detections={detections}
            cameraDetections={cameraDetections}
            satelliteObservations={satelliteObservations}
            selectedObservationId={selectedObservation?.id ?? null}
            onSelectObservation={(id) => void onSelectObservation(id)}
            heightClass="h-[490px]"
          />

          {/* Compact Pass & Thermal Telemetry Bar */}
          {satelliteStats && (
            <div className="amber-panel flex flex-wrap items-center justify-between gap-x-5 gap-y-2 px-3.5 py-2.5 font-mono text-[11px] tabular-nums">
              <div className="flex items-center gap-2">
                <Satellite aria-hidden="true" className="h-3.5 w-3.5 text-gold" />
                <span className="text-ink-faint">Corpus</span>
                <span className="font-semibold text-ink">
                  {satelliteStats.total_observations.toLocaleString()}
                </span>
                <span className="text-mint">
                  IN {satelliteStats.india_observations.toLocaleString()} ({indiaShare}%)
                </span>
                <span className="text-ink-faint">
                  · EXT {satelliteStats.outside_india_observations.toLocaleString()}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-4">
                <span>
                  <span className="text-ink-faint">Window Day/Night </span>
                  <span className="text-ink">
                    {dayCount}D / {nightCount}N
                  </span>
                </span>
                <span>
                  <span className="text-ink-faint">Window Peak FRP </span>
                  <span className="text-coral">{windowMaxFrp.toFixed(1)} MW</span>
                </span>
                <span>
                  <span className="text-ink-faint">Corpus Max FRP </span>
                  <span className="text-sun">
                    {satelliteStats.max_frp_mw !== null
                      ? `${satelliteStats.max_frp_mw.toFixed(1)} MW`
                      : '—'}
                  </span>
                </span>
              </div>
            </div>
          )}

          <SatelliteLimitNotice
            displayedCount={satelliteObservations.length}
            stats={satelliteStats}
            filters={satelliteFilters}
          />
        </div>

        <div className="space-y-3 xl:col-span-4">
          <SatelliteObservationInspector
            observation={selectedObservation}
            loading={detailLoading}
            error={detailError}
            onClose={() => void onSelectObservation(null)}
          />
          <AlertPanel alerts={alerts} />
        </div>
      </div>

      <IncidentTable incidents={incidents.slice(0, 10)} />
    </div>
  );
}
