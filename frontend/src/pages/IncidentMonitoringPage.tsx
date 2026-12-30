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

const FILTER_LABEL_CLASSES =
  'font-mono text-[9.5px] uppercase tracking-[0.14em] text-ink-faint';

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

      <div className="amber-panel p-4">
        <div className="mb-3.5 flex flex-wrap items-center justify-between gap-3 border-b border-line/60 pb-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-gold/30 bg-gold/10 text-gold shadow-[inset_0_1px_0_rgba(255,236,200,0.12)]">
              <Filter aria-hidden="true" className="h-4 w-4" strokeWidth={1.9} />
            </span>
            <div className="leading-tight">
              <div className="font-display text-[15px] font-semibold tracking-[-0.01em] text-ink">
                Operational &amp; Satellite Filters
              </div>
              <div className="mt-0.5 font-mono text-[9px] uppercase tracking-[0.14em] text-ink-faint">
                Scope the map, VIIRS overlay &amp; incident register
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleResetFilters}
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-line-strong/70 bg-white/[0.03] px-3 text-[11px] font-medium text-ink-muted transition-[background-color,border-color,color,translate] duration-300 ease-out-expo hover:-translate-y-0.5 hover:border-sun/40 hover:bg-white/[0.06] hover:text-ink active:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sun"
            >
              <RotateCcw aria-hidden="true" className="h-3 w-3" />
              <span>Reset</span>
            </button>
            <CreateIncidentModal onCreate={onCreateIncident} />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-x-3 gap-y-3 text-xs sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-9">
          <label className="flex min-w-0 flex-col gap-1.5">
            <span className={FILTER_LABEL_CLASSES}>Boundary</span>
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
              className="w-full min-w-0"
            >
              <option value="india">India Polygon</option>
              <option value="all">All South Asia</option>
              <option value="outside">Outside India</option>
            </select>
          </label>

          <label className="flex min-w-0 flex-col gap-1.5">
            <span className={FILTER_LABEL_CLASSES}>Geographic Zone</span>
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
              className="w-full min-w-0"
            >
              {Object.entries(GEO_PRESETS).map(([key, cfg]) => (
                <option key={key} value={key}>
                  {cfg.label}
                </option>
              ))}
            </select>
          </label>

          <label className="flex min-w-0 flex-col gap-1.5">
            <span className={FILTER_LABEL_CLASSES}>VIIRS Conf.</span>
            <select
              value={satelliteFilters.confidence}
              onChange={(e) =>
                onChangeSatelliteFilters({ ...satelliteFilters, confidence: e.target.value })
              }
              className="w-full min-w-0"
            >
              <option value="">All</option>
              <option value="high">High</option>
              <option value="nominal">Nominal</option>
              <option value="low">Low</option>
            </select>
          </label>

          <label className="flex min-w-0 flex-col gap-1.5">
            <span className={FILTER_LABEL_CLASSES}>Date (UTC)</span>
            <input
              type="date"
              value={satelliteFilters.date}
              onChange={(e) =>
                onChangeSatelliteFilters({ ...satelliteFilters, date: e.target.value })
              }
              className="w-full min-w-0"
            />
          </label>

          <label className="flex min-w-0 flex-col gap-1.5">
            <span className={FILTER_LABEL_CLASSES}>Min FRP (MW)</span>
            <input
              type="number"
              min="0"
              step="1"
              placeholder="e.g. 10"
              value={satelliteFilters.minFrp}
              onChange={(e) =>
                onChangeSatelliteFilters({ ...satelliteFilters, minFrp: e.target.value })
              }
              className="w-full min-w-0 font-mono tabular-nums"
            />
          </label>

          <label className="flex min-w-0 flex-col gap-1.5">
            <span className={FILTER_LABEL_CLASSES}>Obs. Limit</span>
            <select
              value={satelliteFilters.limit}
              onChange={(e) =>
                onChangeSatelliteFilters({
                  ...satelliteFilters,
                  limit: Number(e.target.value),
                })
              }
              className="w-full min-w-0 font-mono tabular-nums"
            >
              <option value={100}>100</option>
              <option value={250}>250</option>
              <option value={500}>500</option>
              <option value={1000}>1,000</option>
              <option value={2000}>2,000</option>
            </select>
          </label>

          <label className="flex min-w-0 flex-col gap-1.5">
            <span className={FILTER_LABEL_CLASSES}>Severity</span>
            <select
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value)}
              className="w-full min-w-0"
            >
              <option value="all">All</option>
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </label>

          <label className="flex min-w-0 flex-col gap-1.5">
            <span className={FILTER_LABEL_CLASSES}>Status</span>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full min-w-0"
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

          <label className="flex min-w-0 flex-col gap-1.5">
            <span className={FILTER_LABEL_CLASSES}>Provenance</span>
            <select
              value={provenanceFilter}
              onChange={(e) =>
                setProvenanceFilter(e.target.value as 'all' | 'observed' | 'simulated')
              }
              className="w-full min-w-0"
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
        <div className="min-w-0 xl:col-span-2">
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
        <div className="min-w-0">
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
