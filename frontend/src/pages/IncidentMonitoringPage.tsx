import { useMemo, useState } from 'react';
import { CreateIncidentModal } from '../components/CreateIncidentModal';
import { IncidentMap } from '../components/IncidentMap';
import { IncidentTable } from '../components/IncidentTable';
import { SatelliteLimitNotice } from '../components/SatelliteLimitNotice';
import { SatelliteObservationInspector } from '../components/SatelliteObservationInspector';
import type { SatelliteFilterState } from '../hooks/useAmberDashboard';
import type {
  CameraDetectionRecord,
  DetectionEvent,
  Incident,
  IncidentCreatePayload,
  SatelliteObservation,
  SatelliteObservationDetail,
  SatelliteStats,
} from '../types/amber';

interface IncidentMonitoringPageProps {
  incidents: Incident[];
  detections: DetectionEvent[];
  cameraDetections?: CameraDetectionRecord[];
  satelliteObservations: SatelliteObservation[];
  satelliteStats: SatelliteStats | null;
  selectedObservation: SatelliteObservationDetail | null;
  detailLoading: boolean;
  detailError: string | null;
  satelliteFilters: SatelliteFilterState;
  onChangeSatelliteFilters: (next: SatelliteFilterState) => void;
  onSelectObservation: (id: string | null) => Promise<void>;
  onCreateIncident: (payload: IncidentCreatePayload) => Promise<void>;
}

export function IncidentMonitoringPage({
  incidents,
  detections,
  cameraDetections = [],
  satelliteObservations,
  satelliteStats,
  selectedObservation,
  detailLoading,
  detailError,
  satelliteFilters,
  onChangeSatelliteFilters,
  onSelectObservation,
  onCreateIncident,
}: IncidentMonitoringPageProps) {
  const [severityFilter, setSeverityFilter] = useState<string>('all');
  const [showSatelliteLayer, setShowSatelliteLayer] = useState<boolean>(true);
  const [showSimulatedIncidents, setShowSimulatedIncidents] = useState<boolean>(true);

  const filteredIncidents = useMemo(() => {
    return incidents.filter((inc) => {
      if (!showSimulatedIncidents && inc.is_simulated) return false;
      if (severityFilter !== 'all' && inc.severity !== severityFilter) return false;
      return true;
    });
  }, [incidents, severityFilter, showSimulatedIncidents]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-800 bg-slate-900/80 px-4 py-3">
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <label className="flex items-center gap-2 text-slate-300">
            <span>Region:</span>
            <select
              value={
                satelliteFilters.withinIndia === undefined
                  ? 'all'
                  : satelliteFilters.withinIndia
                    ? 'india'
                    : 'outside'
              }
              onChange={(e) => {
                const v = e.target.value;
                onChangeSatelliteFilters({
                  ...satelliteFilters,
                  withinIndia: v === 'all' ? undefined : v === 'india',
                });
              }}
              className="rounded border border-slate-700 bg-slate-950 px-2.5 py-1 text-slate-100 focus:border-amber-500 focus:outline-none"
            >
              <option value="india">India Polygon Only</option>
              <option value="all">All South Asia</option>
              <option value="outside">Outside India Only</option>
            </select>
          </label>

          <label className="flex items-center gap-2 text-slate-300">
            <span>VIIRS Confidence:</span>
            <select
              value={satelliteFilters.confidence}
              onChange={(e) =>
                onChangeSatelliteFilters({ ...satelliteFilters, confidence: e.target.value })
              }
              className="rounded border border-slate-700 bg-slate-950 px-2.5 py-1 text-slate-100 focus:border-amber-500 focus:outline-none"
            >
              <option value="">All</option>
              <option value="high">High</option>
              <option value="nominal">Nominal</option>
              <option value="low">Low</option>
            </select>
          </label>

          <label className="flex items-center gap-2 text-slate-300">
            <span>Date:</span>
            <input
              type="date"
              value={satelliteFilters.date}
              onChange={(e) =>
                onChangeSatelliteFilters({ ...satelliteFilters, date: e.target.value })
              }
              className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-slate-100 focus:border-amber-500 focus:outline-none"
            />
          </label>

          <label className="flex items-center gap-2 text-slate-300">
            <span>Incident Severity:</span>
            <select
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value)}
              className="rounded border border-slate-700 bg-slate-950 px-2.5 py-1 text-slate-100 focus:border-amber-500 focus:outline-none"
            >
              <option value="all">All</option>
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </label>

          <label className="flex items-center gap-2 text-slate-300">
            <input
              type="checkbox"
              checked={showSatelliteLayer}
              onChange={(e) => setShowSatelliteLayer(e.target.checked)}
              className="rounded border-slate-700 bg-slate-950"
            />
            <span>Actual VIIRS ({satelliteObservations.length})</span>
          </label>

          <label className="flex items-center gap-2 text-slate-300">
            <input
              type="checkbox"
              checked={showSimulatedIncidents}
              onChange={(e) => setShowSimulatedIncidents(e.target.checked)}
              className="rounded border-slate-700 bg-slate-950"
            />
            <span>Simulated Incidents</span>
          </label>
        </div>

        <CreateIncidentModal onCreate={onCreateIncident} />
      </div>

      <SatelliteLimitNotice
        displayedCount={showSatelliteLayer ? satelliteObservations.length : 0}
        stats={satelliteStats}
        filters={satelliteFilters}
      />

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <IncidentMap
            incidents={filteredIncidents}
            detections={detections}
            cameraDetections={cameraDetections}
            satelliteObservations={showSatelliteLayer ? satelliteObservations : []}
            onSelectObservation={(id) => void onSelectObservation(id)}
            heightClass="h-[480px]"
          />
        </div>
        <div>
          <SatelliteObservationInspector
            observation={selectedObservation}
            loading={detailLoading}
            error={detailError}
            onClose={() => void onSelectObservation(null)}
          />
        </div>
      </div>

      <IncidentTable incidents={filteredIncidents} />
    </div>
  );
}
