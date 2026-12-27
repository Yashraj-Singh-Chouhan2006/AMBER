import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Camera, Clock, GitMerge, Play, Satellite, ShieldAlert } from 'lucide-react';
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
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#E7A93B]/30 bg-[#2C200B]/70 px-4 py-2.5 text-xs text-[#F7D794]">
        <div className="flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 shrink-0 text-[#E7A93B]" />
          <span>
            <strong>Provisional Evidence Associations:</strong> Spatial-temporal links between
            NASA FIRMS VIIRS and YOLO11s camera detections do not confirm wildfires or trigger
            automated incidents/alerts.
          </span>
        </div>
      </div>

      <form
        onSubmit={(e) => void handleRun(e)}
        className="flex flex-wrap items-end justify-between gap-3 rounded-md border border-[#253241] bg-[#141C26] p-4 text-xs"
      >
        <div className="flex flex-wrap items-end gap-3">
          <label className="block">
            <span className="mb-1 block font-mono text-[10px] uppercase text-[#8998A9]">
              Spatial Radius (km)
            </span>
            <input
              type="number"
              step="0.5"
              min="0.5"
              max="100"
              value={radiusKm}
              onChange={(e) => setRadiusKm(e.target.value)}
              className="w-28 rounded border border-[#253241] bg-[#101720] px-2.5 py-1.5 font-mono text-[#EDF2F7]"
            />
          </label>
          <label className="block">
            <span className="mb-1 block font-mono text-[10px] uppercase text-[#8998A9]">
              Time Window (min)
            </span>
            <input
              type="number"
              min="1"
              max="10080"
              value={windowMin}
              onChange={(e) => setWindowMin(e.target.value)}
              className="w-28 rounded border border-[#253241] bg-[#101720] px-2.5 py-1.5 font-mono text-[#EDF2F7]"
            />
          </label>
          <label className="flex items-center gap-2 pb-1.5 text-[#8998A9]">
            <input
              type="checkbox"
              checked={indiaOnly}
              onChange={(e) => setIndiaOnly(e.target.checked)}
              className="rounded border-[#334457] bg-[#101720]"
            />
            <span>India Polygon Only</span>
          </label>
        </div>

        <button
          type="submit"
          disabled={running}
          className="inline-flex items-center gap-2 rounded-md bg-[#E7A93B] px-3.5 py-2 text-xs font-semibold text-[#1F1402] hover:bg-[#f0b954] disabled:opacity-50"
        >
          <Play className="h-3.5 w-3.5" />
          <span>{running ? 'Correlating...' : 'Run Evidence Correlation'}</span>
        </button>
      </form>

      {runSummary && (
        <div className="rounded-md border border-[#45C99A]/35 bg-[#0B2920]/70 px-4 py-2.5 font-mono text-[11px] text-[#A7F3D0]">
          Evaluated {runSummary.camera_candidates_evaluated} camera detections (skipped{' '}
          {runSummary.skipped_missing_coordinates} missing coords) · New:{' '}
          {runSummary.new_associations} · Existing: {runSummary.existing_associations}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-md border border-[#EF6262]/40 bg-[#331216] px-4 py-2.5 text-xs text-[#FBCACA]"
        >
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <IncidentMap
            incidents={[]}
            cameraDetections={camMarkers}
            satelliteObservations={satMarkers}
            correlationLines={linkLines}
            heightClass="h-[380px]"
          />
        </div>

        <div className="rounded-md border border-[#253241] bg-[#141C26] p-4 text-xs">
          <div className="mb-3 flex items-center gap-2 border-b border-[#253241] pb-2">
            <Clock className="h-4 w-4 text-[#E7A93B]" />
            <h2 className="font-display text-sm font-semibold text-[#EDF2F7]">
              Chronological Evidence Timeline
            </h2>
          </div>

          {!selectedDetail ? (
            <p className="text-[#8998A9]">
              Select any correlation row below to inspect its chronological satellite &amp; camera
              timeline and isolate its map link.
            </p>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between font-mono text-[11px] text-[#8998A9]">
                <span>
                  {selectedDetail.distance_km} km · Δ{selectedDetail.time_delta_minutes} min
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedDetail(null)}
                  className="text-[#E7A93B] hover:underline"
                >
                  Show All
                </button>
              </div>
              <div className="space-y-2 border-l-2 border-[#334457] pl-3">
                {selectedDetail.timeline.map((item, idx) => (
                  <div key={idx} className="rounded border border-[#253241] bg-[#101720] p-2.5">
                    <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase">
                      {item.source_type === 'firms_viirs' ? (
                        <Satellite className="h-3 w-3 text-[#E7A93B]" />
                      ) : (
                        <Camera className="h-3 w-3 text-[#22d3ee]" />
                      )}
                      <span className="text-[#EDF2F7]">{item.source_type}</span>
                      <span className="ml-auto text-[#8998A9]">
                        {formatUtcTimestamp(item.timestamp)}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-[#8998A9]">{item.summary}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="rounded-md border border-[#253241] bg-[#141C26] p-4 text-xs">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#253241] pb-3">
          <div className="flex items-center gap-2">
            <GitMerge className="h-4 w-4 text-[#E7A93B]" />
            <h2 className="font-display text-sm font-semibold text-[#EDF2F7]">
              Associated Evidence Pairs ({correlations.length})
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <select
              aria-label="Filter correlation source"
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value as 'all' | 'satellite' | 'camera')}
              className="rounded border border-[#253241] bg-[#101720] px-2 py-1 text-[#EDF2F7]"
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
              className="rounded border border-[#253241] bg-[#101720] px-2 py-1 font-mono text-[#EDF2F7]"
            />
            <input
              type="text"
              placeholder="Camera ID..."
              value={cameraFilter}
              onChange={(e) => setCameraFilter(e.target.value)}
              onBlur={() => void loadCorrelations()}
              className="w-28 rounded border border-[#253241] bg-[#101720] px-2 py-1 text-[#EDF2F7]"
            />
          </div>
        </div>

        {loading ? (
          <div className="py-6 text-center text-[#8998A9]">Loading evidence correlations...</div>
        ) : correlations.length === 0 ? (
          <div className="py-6 text-center text-[#8998A9]">
            No satellite-camera correlations found for the current filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#253241] bg-[#101720] font-mono text-[10px] uppercase text-[#8998A9]">
                <tr>
                  <th className="px-3 py-2">Satellite (VIIRS)</th>
                  <th className="px-3 py-2">Camera (YOLO11s)</th>
                  <th className="px-3 py-2">Distance</th>
                  <th className="px-3 py-2">Time Delta</th>
                  <th className="px-3 py-2">Proximity Score</th>
                  <th className="px-3 py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#253241]">
                {correlations.map((c) => {
                  const sat = c.evidence_summary.satellite;
                  const cam = c.evidence_summary.camera;
                  return (
                    <tr
                      key={c.id}
                      onClick={() => void handleSelect(c.id)}
                      className="cursor-pointer hover:bg-[#17212D]"
                    >
                      <td className="px-3 py-2 font-mono text-[11px]">
                        <span className="text-[#E7A93B]">{sat?.satellite ?? 'VIIRS'}</span> ·{' '}
                        {sat ? `${sat.frp.toFixed(1)} MW (${sat.raw_confidence})` : c.satellite_observation_id.slice(0, 8)}
                      </td>
                      <td className="px-3 py-2 font-mono text-[11px]">
                        <span className="text-[#22d3ee]">{cam?.camera_id ?? 'cam'}</span> ·{' '}
                        {cam ? `${cam.predicted_class} (${(cam.raw_confidence * 100).toFixed(0)}%)` : c.camera_detection_id.slice(0, 8)}
                      </td>
                      <td className="px-3 py-2 font-mono tabular-nums">{c.distance_km.toFixed(2)} km</td>
                      <td className="px-3 py-2 font-mono tabular-nums">{c.time_delta_minutes.toFixed(1)} min</td>
                      <td className="px-3 py-2 font-mono tabular-nums">
                        {(c.association_score * 100).toFixed(0)}% (heuristic)
                      </td>
                      <td className="px-3 py-2 font-mono text-[11px] text-[#8998A9]">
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
