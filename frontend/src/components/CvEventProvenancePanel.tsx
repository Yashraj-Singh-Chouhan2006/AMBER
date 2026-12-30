import { useCallback, useEffect, useMemo, useState } from 'react';
import { Camera, Eye, Info, X } from 'lucide-react';
import { amberApi } from '../services/api';
import type { DetectionEvent } from '../types/amber';
import { formatUtcTimestamp } from '../utils/formatting';
import { EmptyState, ErrorBanner, SkeletonBlock } from './Primitives';
import { StatusBadge } from './StatusBadge';

type CameraConnectionStatus = 'connected' | 'disconnected' | 'unavailable' | 'simulated';

interface DerivedCameraSource {
  id: string;
  label: string;
  latitude: number;
  longitude: number;
  status: CameraConnectionStatus;
  lastDetectedAt: string;
  detectionCount: number;
}

const DT_LABEL_CLASSES = 'font-mono text-[9.5px] uppercase tracking-[0.14em] text-ink-faint';

function getCameraId(det: DetectionEvent): string {
  const candidates = [det.metadata?.camera_id, det.metadata?.device_id, det.metadata?.stream_id];
  for (const c of candidates) {
    if (typeof c === 'string' && c.trim() !== '') return c.trim();
  }
  return `unassigned-${det.id.slice(0, 6)}`;
}

function getClassification(det: DetectionEvent): string {
  const raw = det.evidence?.label ?? det.evidence?.class ?? det.evidence?.detection_type;
  if (typeof raw === 'string' && raw.trim() !== '') return raw.trim();
  if (typeof det.evidence?.smoke_score === 'number') return 'Smoke';
  if (typeof det.evidence?.fire_score === 'number') return 'Fire';
  return 'CV Anomaly';
}

function cameraStatusBadgeClass(status: CameraConnectionStatus): string {
  switch (status) {
    case 'connected':
      return 'border-mint/35 bg-mint/10 text-mint';
    case 'disconnected':
      return 'border-crimson/35 bg-crimson/10 text-[#ff9aa5]';
    case 'simulated':
      return 'border-gold/35 bg-gold/10 text-sun';
    case 'unavailable':
    default:
      return 'border-line-strong/60 bg-white/[0.04] text-ink-faint';
  }
}

export function CvEventProvenancePanel() {
  const [detections, setDetections] = useState<DetectionEvent[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [fetchTick, setFetchTick] = useState<number>(0);
  const [provenanceFilter, setProvenanceFilter] = useState<'all' | 'observed' | 'simulated'>('all');
  const [selectedDetection, setSelectedDetection] = useState<DetectionEvent | null>(null);

  useEffect(() => {
    let active = true;
    const loadCvDetections = async () => {
      try {
        const rows = await amberApi.getDetections({ source_type: 'cv_camera', limit: 200 });
        if (!active) return;
        setDetections(Array.isArray(rows) ? rows : []);
        setError(null);
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Failed to load CV camera detections');
      } finally {
        if (active) setLoading(false);
      }
    };
    void loadCvDetections();
    return () => {
      active = false;
    };
  }, [fetchTick]);

  const handleRetry = useCallback(() => {
    setLoading(true);
    setError(null);
    setFetchTick((t) => t + 1);
  }, []);

  const filteredDetections = useMemo(() => {
    return detections.filter((det) => {
      if (provenanceFilter === 'observed' && det.is_simulated) return false;
      if (provenanceFilter === 'simulated' && !det.is_simulated) return false;
      return true;
    });
  }, [detections, provenanceFilter]);

  const cameraSources = useMemo<DerivedCameraSource[]>(() => {
    const map = new Map<string, DerivedCameraSource>();
    for (const det of filteredDetections) {
      const camId = getCameraId(det);
      const existing = map.get(camId);
      const status: CameraConnectionStatus = det.is_simulated ? 'simulated' : 'unavailable';
      if (!existing) {
        map.set(camId, {
          id: camId,
          label:
            typeof det.metadata?.camera_name === 'string' && det.metadata.camera_name.trim() !== ''
              ? det.metadata.camera_name
              : camId,
          latitude: det.latitude,
          longitude: det.longitude,
          status,
          lastDetectedAt: det.detected_at,
          detectionCount: 1,
        });
      } else {
        existing.detectionCount += 1;
        if (det.detected_at > existing.lastDetectedAt) {
          existing.lastDetectedAt = det.detected_at;
        }
      }
    }
    return Array.from(map.values());
  }, [filteredDetections]);

  const simulatedCount = useMemo(
    () => filteredDetections.filter((d) => d.is_simulated).length,
    [filteredDetections],
  );
  const observedCount = filteredDetections.length - simulatedCount;
  const avgConfidence = useMemo(() => {
    if (filteredDetections.length === 0) return null;
    const sum = filteredDetections.reduce((acc, d) => acc + d.confidence, 0);
    return Math.round((sum / filteredDetections.length) * 100);
  }, [filteredDetections]);

  if (loading && detections.length === 0) {
    return (
      <div data-testid="cv-event-provenance-panel" className="space-y-4">
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div key={idx} className="amber-panel space-y-2.5 p-3.5">
              <SkeletonBlock className="h-3 w-24" />
              <SkeletonBlock className="h-6 w-16" />
              <SkeletonBlock className="h-2.5 w-28" />
            </div>
          ))}
        </div>
        <div className="amber-panel p-4">
          <SkeletonBlock className="h-64 w-full" />
        </div>
      </div>
    );
  }

  return (
    <div data-testid="cv-event-provenance-panel" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-line/70 bg-[#170c24]/70 px-4 py-3 text-xs leading-5 text-ink-muted">
        <div className="flex items-start gap-2.5">
          <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-orchid/25 bg-orchid/10 text-orchid">
            <Info aria-hidden="true" className="h-3.5 w-3.5" />
          </span>
          <span>
            <strong className="text-ink">Persisted cv_camera event provenance:</strong>{' '}
            Loaded from <code className="font-mono text-peach">GET /api/v1/detections</code>. Frame
            inference and candidate camera records live in the Inference &amp; Camera Detections
            view.
          </span>
        </div>
        <span className="font-mono text-[10px] text-ink-faint">
          source_type=cv_camera · limit=200
        </span>
      </div>

      {error && (
        <ErrorBanner title="CV Event Telemetry Error" message={error} onRetry={handleRetry} />
      )}

      {/* Summary Strip */}
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <div className="amber-panel amber-kpi">
          <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-faint">
            CV Detection Events
          </div>
          <div className="mt-2 font-display text-[1.65rem] font-semibold leading-none text-mint tabular-nums">
            {filteredDetections.length}
          </div>
          <div className="mt-1.5 font-mono text-[10px] text-ink-faint">
            {simulatedCount} simulated · {observedCount} observed
          </div>
        </div>

        <div className="amber-panel amber-kpi">
          <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-faint">
            Derived Camera Sources
          </div>
          <div className="mt-2 font-display text-[1.65rem] font-semibold leading-none text-orchid tabular-nums">
            {cameraSources.length}
          </div>
          <div className="mt-1.5 font-mono text-[10px] text-ink-faint">
            From persisted cv_camera metadata
          </div>
        </div>

        <div className="amber-panel amber-kpi">
          <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-faint">
            Mean Confidence
          </div>
          <div className="mt-2 font-display text-[1.65rem] font-semibold leading-none text-sun tabular-nums">
            {avgConfidence !== null ? `${avgConfidence}%` : '—'}
          </div>
          <div className="mt-1.5 font-mono text-[10px] text-ink-faint">
            Across loaded cv_camera events
          </div>
        </div>

        <div className="amber-panel amber-kpi">
          <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-faint">
            Live Stream Status
          </div>
          <div className="mt-2 font-display text-lg font-semibold leading-tight text-ink-faint">
            Unavailable
          </div>
          <div className="mt-1.5 font-mono text-[10px] text-ink-faint">
            Image inference available above
          </div>
        </div>
      </div>

      {/* Derived Camera Sources */}
      <div className="amber-panel p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2.5 border-b border-line/60 pb-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-mint/25 bg-mint/10 text-mint">
              <Camera aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.9} />
            </span>
            <h2 className="font-display text-[15px] font-semibold tracking-[-0.01em] text-ink">
              Derived Camera Sources
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
            <span className="rounded-md border border-mint/35 bg-mint/10 px-2 py-0.5 text-mint">
              Connected: 0
            </span>
            <span className="rounded-md border border-crimson/35 bg-crimson/10 px-2 py-0.5 text-[#ff9aa5]">
              Disconnected: 0
            </span>
            <span className="rounded-md border border-line-strong/60 bg-white/[0.04] px-2 py-0.5 text-ink-faint">
              Unavailable
            </span>
            <span className="rounded-md border border-gold/35 bg-gold/10 px-2 py-0.5 text-sun">
              Simulated: {cameraSources.filter((c) => c.status === 'simulated').length}
            </span>
          </div>
        </div>

        {cameraSources.length === 0 ? (
          <div className="py-4 text-center text-xs text-ink-faint">
            No <code className="font-mono">cv_camera</code> sources recorded yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 text-xs sm:grid-cols-2 xl:grid-cols-3">
            {cameraSources.map((cam) => (
              <div
                key={cam.id}
                className="rounded-xl border border-line/60 bg-[#170c24]/70 p-3 transition-[border-color,background-color,translate] duration-300 ease-out-expo hover:-translate-y-0.5 hover:border-line-strong hover:bg-white/[0.03]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-semibold text-ink">{cam.label}</span>
                  <span
                    className={`rounded-md border px-2 py-0.5 font-mono text-[10px] uppercase ${cameraStatusBadgeClass(cam.status)}`}
                  >
                    {cam.status}
                  </span>
                </div>
                <div className="mt-1.5 flex items-center justify-between font-mono text-[10px] text-ink-faint tabular-nums">
                  <span>
                    {cam.latitude.toFixed(4)}, {cam.longitude.toFixed(4)}
                  </span>
                  <span>{cam.detectionCount} event(s)</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* CV Detections Table + Inspector */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="min-w-0 xl:col-span-2">
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-[15px] font-semibold tracking-[-0.01em] text-ink">
              Persisted CV Camera Detections
            </h2>
            <label className="flex items-center gap-2 text-xs text-ink-faint">
              <span className="font-mono text-[10px] uppercase tracking-[0.12em]">Provenance:</span>
              <select
                aria-label="CV Provenance Filter"
                value={provenanceFilter}
                onChange={(e) =>
                  setProvenanceFilter(e.target.value as 'all' | 'observed' | 'simulated')
                }
              >
                <option value="all">All Records</option>
                <option value="observed">Observed Only</option>
                <option value="simulated">Simulated Only</option>
              </select>
            </label>
          </div>

          {filteredDetections.length === 0 ? (
            <EmptyState
              title="No CV camera detections recorded"
              description="No persisted cv_camera detection events were returned by GET /api/v1/detections?source_type=cv_camera."
            />
          ) : (
            <div className="amber-panel overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-line/60 bg-[#170c24]/70 font-mono text-[9.5px] uppercase tracking-[0.14em] text-ink-faint">
                    <tr>
                      <th className="whitespace-nowrap px-4 py-2.5 font-medium">Classification</th>
                      <th className="whitespace-nowrap px-4 py-2.5 font-medium">Camera Source</th>
                      <th className="whitespace-nowrap px-4 py-2.5 font-medium">Location</th>
                      <th className="whitespace-nowrap px-4 py-2.5 font-medium">Confidence</th>
                      <th className="whitespace-nowrap px-4 py-2.5 font-medium">Provenance</th>
                      <th className="whitespace-nowrap px-4 py-2.5 font-medium">Detected (UTC)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line/45 text-ink">
                    {filteredDetections.map((det) => {
                      const isSelected = selectedDetection?.id === det.id;
                      return (
                        <tr
                          key={det.id}
                          onClick={() => setSelectedDetection(det)}
                          className={`cursor-pointer transition-colors duration-200 ${
                            isSelected
                              ? 'bg-mint/[0.07] shadow-[inset_2px_0_0_rgba(118,215,190,0.7)]'
                              : 'hover:bg-white/[0.035]'
                          }`}
                        >
                          <td className="px-4 py-3 font-medium text-mint">
                            {getClassification(det)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] text-ink">
                            {getCameraId(det)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] text-ink-faint tabular-nums">
                            {det.latitude.toFixed(4)}, {det.longitude.toFixed(4)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] text-ink-muted tabular-nums">
                            {Math.round(det.confidence * 100)}%
                          </td>
                          <td className="px-4 py-3">
                            {det.is_simulated ? (
                              <StatusBadge value="simulated" tone="simulated" />
                            ) : (
                              <StatusBadge value="observed" tone="neutral" />
                            )}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] text-ink-faint tabular-nums">
                            {formatUtcTimestamp(det.detected_at)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Camera & Detection Inspector */}
        <div className="min-w-0">
          {selectedDetection ? (
            <div className="amber-panel p-4 text-xs">
              <div className="mb-3 flex items-center justify-between gap-2 border-b border-line/60 pb-3">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-orchid/25 bg-orchid/10 text-orchid">
                    <Eye aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.9} />
                  </span>
                  <span className="font-display text-[15px] font-semibold tracking-[-0.01em] text-ink">
                    CV Detection Inspector
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedDetection(null)}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-line/60 bg-white/[0.03] text-ink-muted transition-[background-color,border-color,color] duration-300 hover:border-sun/40 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sun"
                  aria-label="Close CV inspector"
                >
                  <X aria-hidden="true" className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="mb-3.5 flex flex-wrap gap-1.5">
                <StatusBadge value={selectedDetection.source_type} tone="source" />
                <StatusBadge value={selectedDetection.processing_status} tone="status" />
                {selectedDetection.is_simulated ? (
                  <StatusBadge value="simulated" tone="simulated" />
                ) : (
                  <StatusBadge value="observed" tone="neutral" />
                )}
              </div>

              <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-[11px]">
                <div>
                  <dt className={DT_LABEL_CLASSES}>Camera Source</dt>
                  <dd className="mt-0.5 font-mono text-ink">
                    {getCameraId(selectedDetection)}
                  </dd>
                </div>
                <div>
                  <dt className={DT_LABEL_CLASSES}>Classification</dt>
                  <dd className="mt-0.5 font-mono font-semibold text-mint">
                    {getClassification(selectedDetection)}
                  </dd>
                </div>
                <div>
                  <dt className={DT_LABEL_CLASSES}>Location</dt>
                  <dd className="mt-0.5 font-mono text-ink tabular-nums">
                    {selectedDetection.latitude.toFixed(5)},{' '}
                    {selectedDetection.longitude.toFixed(5)}
                  </dd>
                </div>
                <div>
                  <dt className={DT_LABEL_CLASSES}>Confidence</dt>
                  <dd className="mt-0.5 font-mono font-semibold text-sun tabular-nums">
                    {Math.round(selectedDetection.confidence * 100)}%
                  </dd>
                </div>
                <div className="col-span-2">
                  <dt className={DT_LABEL_CLASSES}>Detected (UTC)</dt>
                  <dd className="mt-0.5 font-mono text-ink tabular-nums">
                    {formatUtcTimestamp(selectedDetection.detected_at)}
                  </dd>
                </div>
              </dl>

              <div className="mt-3.5 border-t border-line/60 pt-3">
                <div className={`mb-1.5 ${DT_LABEL_CLASSES}`}>Evidence Payload</div>
                <pre className="max-h-36 overflow-auto rounded-xl border border-line/70 bg-[#100817] p-3 font-mono text-[10px] leading-relaxed text-ink">
                  {JSON.stringify(selectedDetection.evidence, null, 2)}
                </pre>
              </div>

              <div className="mt-3.5 border-t border-line/60 pt-3">
                <div className={`mb-1.5 ${DT_LABEL_CLASSES}`}>Camera Metadata</div>
                <pre className="max-h-36 overflow-auto rounded-xl border border-line/70 bg-[#100817] p-3 font-mono text-[10px] leading-relaxed text-ink-muted">
                  {JSON.stringify(selectedDetection.metadata, null, 2)}
                </pre>
              </div>
            </div>
          ) : (
            <div className="amber-panel p-4 text-xs text-ink-muted">
              <div className="flex items-center gap-2.5 font-display text-[15px] font-semibold text-ink">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-orchid/25 bg-orchid/10 text-orchid">
                  <Eye aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.9} />
                </span>
                <span>CV Detection Inspector</span>
              </div>
              <p className="mt-2.5 leading-relaxed">
                Select any persisted <code className="font-mono text-peach">cv_camera</code> event
                to inspect camera identity, classification, confidence, evidence payload, and
                metadata.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
