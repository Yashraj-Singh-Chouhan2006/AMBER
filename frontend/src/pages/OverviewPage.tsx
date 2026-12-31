import { useEffect, useState } from 'react';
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

type SideTab = 'alerts' | 'inspector' | 'iot';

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
  const [sideTab, setSideTab] = useState<SideTab>('alerts');

  // Automatically bring the Observation Inspector into view when a marker is clicked
  useEffect(() => {
    if (selectedObservation || detailLoading || detailError) {
      setSideTab('inspector');
    }
  }, [selectedObservation, detailLoading, detailError]);

  const isInitialLoading = loading && !summary && incidents.length === 0;

  if (isInitialLoading) {
    return (
      <div className="space-y-4">
        <SummaryCardsSkeleton />
        <SkeletonBlock className="h-11 w-full rounded-xl" />
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          <SkeletonBlock className="h-[520px] rounded-xl xl:col-span-8" />
          <SkeletonBlock className="h-[520px] rounded-xl xl:col-span-4" />
        </div>
        <SkeletonBlock className="h-56 w-full rounded-xl" />
      </div>
    );
  }

  const partialFailures = Object.entries(partialErrors)
    .filter(([, msg]) => Boolean(msg))
    .map(([key]) => key);

  return (
    <div className="space-y-5">
      {partialFailures.length > 0 && (
        <ErrorBanner
          title="Partial Telemetry Degraded"
          message={`Some endpoints failed to respond (${partialFailures.join(', ')}). Displaying available data.`}
          onRetry={onRetry}
        />
      )}

      {/* 4 Clean KPI Cards */}
      <SummaryCards summary={summary} />

      {/* Main Spatial Workspace + Tabbed Side Panel */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="space-y-3 xl:col-span-8">
          <IncidentMap
            incidents={incidents}
            detections={detections}
            cameraDetections={cameraDetections}
            satelliteObservations={satelliteObservations}
            selectedObservationId={selectedObservation?.id ?? null}
            onSelectObservation={(id) => void onSelectObservation(id)}
            heightClass="h-[520px]"
          />

          <SatelliteLimitNotice
            displayedCount={satelliteObservations.length}
            stats={satelliteStats}
            filters={satelliteFilters}
          />
        </div>

        {/* Clean Tabbed Side Drawer: Alerts | Observation Inspector | IoT Feed */}
        <div className="space-y-3 xl:col-span-4">
          <div
            role="tablist"
            aria-label="Overview side panel"
            className="grid grid-cols-3 gap-1 rounded-xl border border-[#EDE3DA]/10 bg-[#161210] p-1 text-xs"
          >
            <button
              type="button"
              role="tab"
              aria-selected={sideTab === 'alerts'}
              onClick={() => setSideTab('alerts')}
              className={`rounded-lg px-2.5 py-1.5 font-medium transition ${
                sideTab === 'alerts'
                  ? 'bg-[#C5794B]/20 text-[#EDE3DA]'
                  : 'text-[#847469] hover:text-[#EDE3DA]'
              }`}
            >
              Alerts ({alerts.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={sideTab === 'inspector'}
              onClick={() => setSideTab('inspector')}
              className={`rounded-lg px-2.5 py-1.5 font-medium transition ${
                sideTab === 'inspector'
                  ? 'bg-[#C5794B]/20 text-[#EDE3DA]'
                  : 'text-[#847469] hover:text-[#EDE3DA]'
              }`}
            >
              Inspector
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={sideTab === 'iot'}
              onClick={() => setSideTab('iot')}
              className={`rounded-lg px-2.5 py-1.5 font-medium transition ${
                sideTab === 'iot'
                  ? 'bg-[#C5794B]/20 text-[#EDE3DA]'
                  : 'text-[#847469] hover:text-[#EDE3DA]'
              }`}
            >
              IoT Feed
            </button>
          </div>

          {sideTab === 'alerts' && <AlertPanel alerts={alerts} />}
          {sideTab === 'inspector' && (
            <SatelliteObservationInspector
              observation={selectedObservation}
              loading={detailLoading}
              error={detailError}
              onClose={() => void onSelectObservation(null)}
            />
          )}
          {sideTab === 'iot' && <IoTTelemetry />}
        </div>
      </div>

      {/* Scannable Recent Incidents */}
      <IncidentTable incidents={incidents.slice(0, 6)} />
    </div>
  );
}
