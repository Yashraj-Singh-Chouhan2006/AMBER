import { useMemo, useState } from 'react';
import { Filter, RotateCcw } from 'lucide-react';
import { CreateIncidentModal } from '../components/CreateIncidentModal';
import { IncidentInvestigationPanel } from '../components/IncidentInvestigationPanel';
import { IncidentMap } from '../components/IncidentMap';
import { IncidentTable } from '../components/IncidentTable';
import { ErrorBanner } from '../components/Primitives';
import { SatelliteLimitNotice } from '../components/SatelliteLimitNotice';
import { SatelliteObservationInspector } from '../components/SatelliteObservationInspector';
import {
  SATELLITE_DISPLAY_LIMIT,
  type PartialErrors,
  type SatelliteFilterState,
} from '../hooks/useAmberDashboard';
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
  partialErrors: PartialErrors;
  onChangeSatelliteFilters: (next: SatelliteFilterState) => void;
  onSelectObservation: (id: string | null) => Promise<void>;
  onCreateIncident: (payload: IncidentCreatePayload) => Promise<void>;
  onRetry: () => void;
}

const GEO_PRESETS: Record<
  string,
  { label: string; minLat?: number; maxLat?: number; minLon?: number; maxLon?: number }
> = {
  all_india: { label: 'All Regions' },
  north: { label: 'Northern India (26°–36°N)', minLat: 26, maxLat: 36, minLon: 72, maxLon: 85 },
  central: { label: 'Central India (19°–26°N)', minLat: 19, maxLat: 26, minLon: 73, maxLon: 85 },
  northeast: { label: 'Northeast (22°–29°N)', minLat: 22, maxLat: 29.5, minLon: 88, maxLon: 97.5 },
  west: { label: 'Western Ghats / West (14°–24°N)', minLat: 14, maxLat: 24, minLon: 68, maxLon: 76.5 },
  south: { label: 'Southern Peninsula (8°–19°N)', minLat: 8, maxLat: 19, minLon: 74, maxLon: 85 },
};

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
  partialErrors,
  onChangeSatelliteFilters,
  onSelectObservation,
  onCreateIncident,
  onRetry,
}: IncidentMonitoringPageProps) {
  const [severityFilter, setSeverityFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [provenanceFilter, setProvenanceFilter] = useState<'all' | 'observed' | 'simulated'>('all');
  const [selectedIncidentId, setSelectedIncidentId] = useState<string | null>(null);

  const filteredIncidents = useMemo(() => {
    return incidents.filter((inc) => {
      if (provenanceFilter === 'observed' && inc.is_simulated) return false;
      if (provenanceFilter === 'simulated' && !inc.is_simulated) return false;
      if (severityFilter !== 'all' && inc.severity !== severityFilter) return false;
      if (statusFilter !== 'all' && inc.incident_status !== statusFilter) return false;
      return true;
    });
  }, [incidents, severityFilter, statusFilter, provenanceFilter]);

  const handleResetFilters = () => {
    setSeverityFilter('all');
    setStatusFilter('all');
    setProvenanceFilter('all');
    onChangeSatelliteFilters({
      withinIndia: true,
      date: '',
      confidence: '',
      minFrp: '',
      limit: SATELLITE_DISPLAY_LIMIT,
      regionPreset: 'all_india',
    });
  };

  return (
    <div className="space-y-4">
      {(partialErrors.incidents || partialErrors.satelliteObservations) && (
        <ErrorBanner
          title="Monitoring Data Warning"
          message={
            partialErrors.incidents ??
            partialErrors.satelliteObservations ??
            'Failed to load monitoring data.'
          }
          onRetry={onRetry}
        />
      )}

      <div className="rounded border border-[#253241] bg-[#141C26] p-3.5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#253241] pb-2.5">
          <div className="flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#EDF2F7]">
            <Filter className="h-3.5 w-3.5 text-[#E7A93B]" />
            <span>Operational & Satellite Filters</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleResetFilters}
              className="inline-flex items-center gap-1 rounded border border-[#334457] bg-[#17212D] px-2.5 py-1 text-[11px] text-[#8998A9] hover:text-[#EDF2F7]"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Reset</span>
            </button>
            <CreateIncidentModal onCreate={onCreateIncident} />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-9">
          <label className="flex flex-col gap-1">
            <span className="font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
              Boundary
            </span>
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
              className="rounded border border-[#253241] bg-[#090D13] px-2 py-1.5 text-[#EDF2F7] focus:border-[#E7A93B] focus:outline-none"
            >
              <option value="india">India Polygon</option>
              <option value="all">All South Asia</option>
              <option value="outside">Outside India</option>
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
              Geographic Zone
            </span>
            <select
              value={satelliteFilters.regionPreset}
              onChange={(e) => {
                const presetKey = e.target.value;
                const preset = GEO_PRESETS[presetKey] ?? GEO_PRESETS.all_india;
                onChangeSatelliteFilters({
                  ...satelliteFilters,
                  regionPreset: presetKey,
                  minLat: preset.minLat,
                  maxLat: preset.maxLat,
                  minLon: preset.minLon,
                  maxLon: preset.maxLon,
                });
              }}
              className="rounded border border-[#253241] bg-[#090D13] px-2 py-1.5 text-[#EDF2F7] focus:border-[#E7A93B] focus:outline-none"
            >
              {Object.entries(GEO_PRESETS).map(([key, cfg]) => (
                <option key={key} value={key}>
                  {cfg.label}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
              VIIRS Conf.
            </span>
            <select
              value={satelliteFilters.confidence}
              onChange={(e) =>
                onChangeSatelliteFilters({ ...satelliteFilters, confidence: e.target.value })
              }
              className="rounded border border-[#253241] bg-[#090D13] px-2 py-1.5 text-[#EDF2F7] focus:border-[#E7A93B] focus:outline-none"
            >
              <option value="">All</option>
              <option value="high">High</option>
              <option value="nominal">Nominal</option>
              <option value="low">Low</option>
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
              Date (UTC)
            </span>
            <input
              type="date"
              value={satelliteFilters.date}
              onChange={(e) =>
                onChangeSatelliteFilters({ ...satelliteFilters, date: e.target.value })
              }
              className="rounded border border-[#253241] bg-[#090D13] px-2 py-1 text-[#EDF2F7] focus:border-[#E7A93B] focus:outline-none"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
              Min FRP (MW)
            </span>
            <input
              type="number"
              min="0"
              step="1"
              placeholder="e.g. 10"
              value={satelliteFilters.minFrp}
              onChange={(e) =>
                onChangeSatelliteFilters({ ...satelliteFilters, minFrp: e.target.value })
              }
              className="rounded border border-[#253241] bg-[#090D13] px-2 py-1.5 font-mono text-[#EDF2F7] placeholder:text-[#8998A9]/60 focus:border-[#E7A93B] focus:outline-none"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
              Obs. Limit
            </span>
            <select
              value={satelliteFilters.limit}
              onChange={(e) =>
                onChangeSatelliteFilters({
                  ...satelliteFilters,
                  limit: Number(e.target.value),
                })
              }
              className="rounded border border-[#253241] bg-[#090D13] px-2 py-1.5 font-mono text-[#EDF2F7] focus:border-[#E7A93B] focus:outline-none"
            >
              <option value={100}>100</option>
              <option value={250}>250</option>
              <option value={500}>500</option>
              <option value={1000}>1,000</option>
              <option value={2000}>2,000</option>
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
              Severity
            </span>
            <select
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value)}
              className="rounded border border-[#253241] bg-[#090D13] px-2 py-1.5 text-[#EDF2F7] focus:border-[#E7A93B] focus:outline-none"
            >
              <option value="all">All</option>
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
              Status
            </span>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded border border-[#253241] bg-[#090D13] px-2 py-1.5 text-[#EDF2F7] focus:border-[#E7A93B] focus:outline-none"
            >
              <option value="all">All</option>
              <option value="open">Open</option>
              <option value="monitoring">Monitoring</option>
              <option value="verified">Verified</option>
              <option value="contained">Contained</option>
              <option value="closed">Closed</option>
              <option value="false_alarm">False Alarm</option>
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
              Provenance
            </span>
            <select
              value={provenanceFilter}
              onChange={(e) =>
                setProvenanceFilter(e.target.value as 'all' | 'observed' | 'simulated')
              }
              className="rounded border border-[#253241] bg-[#090D13] px-2 py-1.5 text-[#EDF2F7] focus:border-[#E7A93B] focus:outline-none"
            >
              <option value="all">All Records</option>
              <option value="observed">Observed Only</option>
              <option value="simulated">Simulated Only</option>
            </select>
          </label>
        </div>
      </div>

      <SatelliteLimitNotice
        displayedCount={satelliteObservations.length}
        stats={satelliteStats}
        filters={satelliteFilters}
      />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <IncidentMap
            incidents={filteredIncidents}
            detections={detections}
            cameraDetections={cameraDetections}
            satelliteObservations={satelliteObservations}
            selectedObservationId={selectedObservation?.id ?? null}
            selectedIncidentId={selectedIncidentId}
            onSelectObservation={(id) => void onSelectObservation(id)}
            onSelectIncident={(inc) => setSelectedIncidentId(inc.id)}
            heightClass="h-[500px]"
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

      <IncidentTable
        incidents={filteredIncidents}
        selectedIncidentId={selectedIncidentId}
        onSelectIncident={(inc) => setSelectedIncidentId(inc.id)}
      />

      <IncidentInvestigationPanel
        selectedIncidentId={selectedIncidentId}
        withinIndia={satelliteFilters.withinIndia}
        onCreateIncident={onCreateIncident}
        onRefreshDashboard={onRetry}
      />
    </div>
  );
}
