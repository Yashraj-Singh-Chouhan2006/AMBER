import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Camera,
  Clock,
  GitMerge,
  Play,
  Satellite,
  ShieldAlert,
} from 'lucide-react';
import { IncidentMap, type CorrelationLinkLine } from '../components/IncidentMap';
import { amberApi } from '../services/api';
import type {
  CameraDetectionRecord,
  CorrelationRunResponse,
  EvidenceCorrelation,
  EvidenceCorrelationDetail,
  SatelliteObservation,
} from '../types/amber';
import { formatUtcTimestamp } from '../utils/formatting';

const FIELD_LABEL_CLASSES = 'mb-1.5 block font-mono text-[9.5px] uppercase tracking-[0.14em] text-ink-faint';

export function CorrelationPage() {
  const [correlations, setCorrelations] = useState<EvidenceCorrelation[]>([]);
  const [selectedDetail, setSelectedDetail] = useState<EvidenceCorrelationDetail | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Run controls
  const [radiusKm, setRadiusKm] = useState('10');
  const [windowMin, setWindowMin] = useState('180');
  const [indiaOnly, setIndiaOnly] = useState(true);
  const [running, setRunning] = useState(false);
  const [runSummary, setRunSummary] = useState<CorrelationRunResponse | null>(null);

  // Filter controls
  const [cameraFilter, setCameraFilter] = useState('');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'satellite' | 'camera'>('all');
  const [dateFilter, setDateFilter] = useState('');

  const loadCorrelations = async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await amberApi.getCorrelations({
        camera_id: cameraFilter.trim() || undefined,
        source: sourceFilter === 'all' ? undefined : sourceFilter,
        start_date: dateFilter ? `${dateFilter}T00:00:00Z` : undefined,
        end_date: dateFilter ? `${dateFilter}T23:59:59Z` : undefined,
        limit: 100,
      });
      setCorrelations(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load correlations');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadCorrelations();
  }, [sourceFilter, dateFilter]);

  const handleRun = async (e: FormEvent) => {
    e.preventDefault();
    setRunning(true);
    setError(null);
    try {
      const res = await amberApi.runCorrelation({
        spatial_radius_km: Number(radiusKm) || 10,
        temporal_window_minutes: Number(windowMin) || 180,
        india_only: indiaOnly,
        camera_id: cameraFilter.trim() || undefined,
      });
      setRunSummary(res);
      await loadCorrelations();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Correlation run failed');
    } finally {
      setRunning(false);
    }
  };

  const handleSelect = async (id: string) => {
    try {
      const detail = await amberApi.getCorrelationDetail(id);
      setSelectedDetail(detail);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load correlation detail');
    }
  };

  // Build map markers & dashed link lines strictly from real correlation records
  const { satMarkers, camMarkers, linkLines } = useMemo(() => {
    const active = selectedDetail ? [selectedDetail] : correlations.slice(0, 25);
    const sats: SatelliteObservation[] = [];
    const cams: CameraDetectionRecord[] = [];
    const lines: CorrelationLinkLine[] = [];

    active.forEach((c) => {
      const s = c.evidence_summary.satellite;
      const k = c.evidence_summary.camera;
      if (s) {
        sats.push({
          id: s.id,
          observation_hash: s.id,
          ingestion_run_id: '',
          detection_event_id: null,
          satellite: s.satellite,
          latitude: s.latitude,
          longitude: s.longitude,
          bright_ti4: 0,
          bright_ti5: 0,
          frp: s.frp,
          raw_confidence: s.raw_confidence,
          acquired_at: s.acquired_at,
          daynight: 'D',
          scan: 0,
          track: 0,
          version: '',
          within_india: s.within_india,
          source_file: s.source_file,
          processing_status: 'ingested',
          ingested_at: s.acquired_at,
        });
      }
      if (k && k.latitude !== null && k.longitude !== null) {
        cams.push({
          id: k.id,
          detection_event_id: null,
          source_type: 'cv_camera',
          camera_id: k.camera_id,
          latitude: k.latitude,
          longitude: k.longitude,
          captured_at: k.timestamp_used,
          processed_at: k.timestamp_used,
          model_name: k.model_name,
          model_version: k.model_version,
          runtime_backend: 'onnxruntime_cpu',
          predicted_class: k.predicted_class,
          raw_confidence: k.raw_confidence,
          detections_json: [],
          image_width: 0,
          image_height: 0,
          image_reference: '',
          inference_duration_ms: 0,
          source_metadata: {},
          processing_status: 'received',
          is_simulated: k.is_simulated,
        });
      }
      if (s && k && k.latitude !== null && k.longitude !== null) {
        lines.push({
          satLat: s.latitude,
          satLon: s.longitude,
          camLat: k.latitude,
          camLon: k.longitude,
          distanceKm: c.distance_km,
        });
      }
    });
    return { satMarkers: sats, camMarkers: cams, linkLines: lines };
  }, [correlations, selectedDetail]);

  return (
    <div className="space-y-4">
      <div className="amber-panel flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs leading-5 text-sun">
        <div className="flex items-start gap-2.5">
          <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-gold/30 bg-gold/10 text-gold">
            <ShieldAlert aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.9} />
          </span>
          <span>
            <strong className="font-semibold text-ink">Provisional Evidence Associations:</strong>{' '}
            Spatial-temporal links between NASA FIRMS VIIRS and YOLO11s camera detections do not
            confirm wildfires or trigger automated incidents/alerts.
          </span>
        </div>
      </div>

      <form
        onSubmit={(e) => void handleRun(e)}
        className="amber-panel flex flex-wrap items-end justify-between gap-4 p-4 text-xs"
      >
        <div className="flex flex-wrap items-end gap-3.5">
          <label className="block">
            <span className={FIELD_LABEL_CLASSES}>Spatial Radius (km)</span>
            <input
              type="number"
              step="0.5"
              min="0.5"
              max="100"
              value={radiusKm}
              onChange={(e) => setRadiusKm(e.target.value)}
              className="w-28 font-mono tabular-nums"
            />
          </label>
          <label className="block">
            <span className={FIELD_LABEL_CLASSES}>Time Window (min)</span>
            <input
              type="number"
              min="1"
              max="10080"
              value={windowMin}
              onChange={(e) => setWindowMin(e.target.value)}
              className="w-28 font-mono tabular-nums"
            />
          </label>
          <label className="amber-subpanel flex cursor-pointer items-center gap-2.5 px-3 py-2.5 text-ink-muted transition-colors duration-300 hover:border-line-strong hover:text-ink">
            <input
              type="checkbox"
              checked={indiaOnly}
              onChange={(e) => setIndiaOnly(e.target.checked)}
              className="h-3.5 w-3.5"
            />
            <span>India Polygon Only</span>
          </label>
        </div>

        <button
          type="submit"
          disabled={running}
          className="btn-sheen btn-solar inline-flex h-10 cursor-pointer items-center gap-2 rounded-full border px-4 text-xs font-semibold transition-[translate,scale,box-shadow,filter] duration-300 ease-out-expo hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sun disabled:pointer-events-none disabled:opacity-50"
        >
          <Play aria-hidden="true" className="h-3.5 w-3.5" />
          <span>{running ? 'Correlating...' : 'Run Evidence Correlation'}</span>
        </button>
      </form>

      {runSummary && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-mint/30 bg-[linear-gradient(135deg,rgba(118,215,190,0.12),rgba(25,13,36,0.55))] px-4 py-3 font-mono text-[11px] leading-5 text-[#b8f1e2]">
          <span
            aria-hidden="true"
            className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-mint shadow-[0_0_8px_rgba(118,215,190,0.8)]"
          />
          <span>
            Evaluated {runSummary.camera_candidates_evaluated} camera detections (skipped{' '}
            {runSummary.skipped_missing_coordinates} missing coords) · New:{' '}
            {runSummary.new_associations} · Existing: {runSummary.existing_associations}
          </span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-2xl border border-crimson/40 bg-[linear-gradient(135deg,rgba(255,77,109,0.14),rgba(255,107,94,0.05))] px-4 py-3 text-xs leading-5 text-[#ffd0d5]"
        >
          <AlertTriangle
            aria-hidden="true"
            className="mt-0.5 h-4 w-4 shrink-0 text-crimson"
            strokeWidth={1.9}
          />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="min-w-0 xl:col-span-2">
          <IncidentMap
            incidents={[]}
            cameraDetections={camMarkers}
            satelliteObservations={satMarkers}
            correlationLines={linkLines}
            heightClass="h-[380px]"
          />
        </div>

        <div className="amber-panel min-w-0 p-4 text-xs">
          <div className="mb-3.5 flex items-center gap-2.5 border-b border-line/60 pb-3">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-gold/30 bg-gold/10 text-gold">
              <Clock aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.9} />
            </span>
            <h2 className="font-display text-[15px] font-semibold tracking-[-0.01em] text-ink">
              Chronological Evidence Timeline
            </h2>
          </div>

          {!selectedDetail ? (
            <p className="leading-relaxed text-ink-muted">
              Select any correlation row below to inspect its chronological satellite &amp; camera
              timeline and isolate its map link.
            </p>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2 font-mono text-[11px] text-ink-muted">
                <span className="tabular-nums">
                  {selectedDetail.distance_km} km · Δ{selectedDetail.time_delta_minutes} min
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedDetail(null)}
                  className="rounded-full border border-gold/30 bg-gold/10 px-2.5 py-0.5 text-sun transition-colors hover:border-gold/50 hover:bg-gold/20"
                >
                  Show All
                </button>
              </div>
              <div className="space-y-2 border-l-2 border-line-strong/70 pl-3">
                {selectedDetail.timeline.map((item, idx) => (
                  <div
                    key={idx}
                    className="amber-subpanel relative p-2.5 before:absolute before:-left-[1.15rem] before:top-4 before:h-2 before:w-2 before:rounded-full before:border-2 before:border-[#190d24] before:bg-gold"
                  >
                    <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wide">
                      {item.source_type === 'firms_viirs' ? (
                        <Satellite aria-hidden="true" className="h-3 w-3 text-gold" />
                      ) : (
                        <Camera aria-hidden="true" className="h-3 w-3 text-periwinkle" />
                      )}
                      <span className="text-ink">{item.source_type}</span>
                      <span className="ml-auto text-ink-faint tabular-nums">
                        {formatUtcTimestamp(item.timestamp)}
                      </span>
                    </div>
                    <p className="mt-1.5 text-[11px] leading-5 text-ink-muted">{item.summary}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="amber-panel p-4 text-xs">
        <div className="mb-3.5 flex flex-wrap items-center justify-between gap-3 border-b border-line/60 pb-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-orchid/30 bg-orchid/10 text-orchid">
              <GitMerge aria-hidden="true" className="h-4 w-4" strokeWidth={1.9} />
            </span>
            <h2 className="font-display text-[15px] font-semibold tracking-[-0.01em] text-ink">
              Associated Evidence Pairs ({correlations.length})
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <select
              aria-label="Filter correlation source"
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value as 'all' | 'satellite' | 'camera')}
            >
              <option value="all">All Sources</option>
              <option value="satellite">Satellite Evidence</option>
              <option value="camera">Camera Evidence</option>
            </select>
            <input
              type="date"
              aria-label="Filter correlation date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="font-mono tabular-nums"
            />
            <input
              type="text"
              placeholder="Camera ID..."
              value={cameraFilter}
              onChange={(e) => setCameraFilter(e.target.value)}
              onBlur={() => void loadCorrelations()}
              className="w-28"
            />
          </div>
        </div>

        {loading ? (
          <div className="py-7 text-center text-ink-faint">Loading evidence correlations...</div>
        ) : correlations.length === 0 ? (
          <div className="py-7 text-center text-ink-faint">
            No satellite-camera correlations found for the current filters.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-line/60">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-line/60 bg-[#170c24]/70 font-mono text-[9.5px] uppercase tracking-[0.14em] text-ink-faint">
                <tr>
                  <th className="whitespace-nowrap px-3.5 py-2.5 font-medium">
                    Satellite (VIIRS)
                  </th>
                  <th className="whitespace-nowrap px-3.5 py-2.5 font-medium">
                    Camera (YOLO11s)
                  </th>
                  <th className="whitespace-nowrap px-3.5 py-2.5 font-medium">Distance</th>
                  <th className="whitespace-nowrap px-3.5 py-2.5 font-medium">Time Delta</th>
                  <th className="whitespace-nowrap px-3.5 py-2.5 font-medium">Proximity Score</th>
                  <th className="whitespace-nowrap px-3.5 py-2.5 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/45 text-ink">
                {correlations.map((c) => {
                  const sat = c.evidence_summary.satellite;
                  const cam = c.evidence_summary.camera;
                  const isSelected = selectedDetail?.id === c.id;
                  return (
                    <tr
                      key={c.id}
                      onClick={() => void handleSelect(c.id)}
                      className={`cursor-pointer transition-colors duration-200 ${
                        isSelected
                          ? 'bg-gold/[0.08] shadow-[inset_2px_0_0_rgba(231,169,59,0.75)]'
                          : 'hover:bg-white/[0.035]'
                      }`}
                    >
                      <td className="whitespace-nowrap px-3.5 py-3 font-mono text-[11px]">
                        <span className="text-sun">{sat?.satellite ?? 'VIIRS'}</span> ·{' '}
                        {sat
                          ? `${sat.frp.toFixed(1)} MW (${sat.raw_confidence})`
                          : c.satellite_observation_id.slice(0, 8)}
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-3 font-mono text-[11px]">
                        <span className="text-periwinkle">{cam?.camera_id ?? 'cam'}</span> ·{' '}
                        {cam
                          ? `${cam.predicted_class} (${(cam.raw_confidence * 100).toFixed(0)}%)`
                          : c.camera_detection_id.slice(0, 8)}
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-3 font-mono tabular-nums">
                        {c.distance_km.toFixed(2)} km
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-3 font-mono tabular-nums">
                        {c.time_delta_minutes.toFixed(1)} min
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-3 font-mono tabular-nums">
                        {(c.association_score * 100).toFixed(0)}% (heuristic)
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-3 font-mono text-[11px] text-ink-faint">
                        {c.correlation_status}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
