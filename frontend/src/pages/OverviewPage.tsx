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
        <div className="amber-panel amber-panel-interactive flex flex-wrap items-center justify-between gap-x-6 gap-y-3 px-4 py-3.5 text-xs">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-gold/30 bg-gold/10 text-gold shadow-[inset_0_1px_0_rgba(255,236,200,0.12)]">
              <Satellite aria-hidden="true" className="h-4 w-4" strokeWidth={1.9} />
            </span>
            <div className="leading-tight">
              <div className="font-display text-[13px] font-semibold tracking-[-0.01em] text-ink">
                VIIRS Telemetry
              </div>
              <div className="font-mono text-[9px] uppercase tracking-[0.14em] text-ink-faint">
                NOAA-21 · Thermal anomalies
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2.5 font-mono text-[11px] tabular-nums">
            <div className="flex items-center gap-2.5">
              <span className="text-ink-faint">Total</span>
              <span className="font-semibold text-ink">
                {satelliteStats.total_observations.toLocaleString()}
              </span>
              <div className="h-1.5 w-16 overflow-hidden rounded-full bg-white/[0.07]">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-mint via-sun to-coral"
                  style={{ width: `${indiaShare}%` }}
                />
              </div>
              <span className="text-mint">
                IN {satelliteStats.india_observations.toLocaleString()}
              </span>
              <span className="text-ink-faint">
                · EXT {satelliteStats.outside_india_observations.toLocaleString()}
              </span>
            </div>

            <div className="hidden h-5 w-px bg-line/70 sm:block" />

            <div className="flex items-center gap-3">
              <span>
                <span className="text-ink-faint">Avg FRP </span>
                <span className="text-sun">
                  {satelliteStats.avg_frp_mw !== null
                    ? `${satelliteStats.avg_frp_mw.toFixed(2)} MW`
                    : '—'}
                </span>
              </span>
              <span>
                <span className="text-ink-faint">Max FRP </span>
                <span className="text-coral">
                  {satelliteStats.max_frp_mw !== null
                    ? `${satelliteStats.max_frp_mw.toFixed(2)} MW`
                    : '—'}
                </span>
              </span>
            </div>

            <div className="hidden h-5 w-px bg-line/70 md:block" />

            <div className="flex items-center gap-2">
              <span className="text-ink-faint">Conf:</span>
              <span className="text-mint">
                High {(satelliteStats.confidence_breakdown.high ?? 0).toLocaleString()}
              </span>
              <span className="text-ink">
                Nom {(satelliteStats.confidence_breakdown.nominal ?? 0).toLocaleString()}
              </span>
              <span className="text-ink-faint">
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
