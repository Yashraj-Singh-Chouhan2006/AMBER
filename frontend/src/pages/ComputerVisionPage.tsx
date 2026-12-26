import { useCallback, useEffect, useMemo, useState } from 'react';
import { Camera, Eye, Info, VideoOff, X } from 'lucide-react';
import {
  EmptyState,
  ErrorBanner,
  SkeletonBlock,
  SummaryCardsSkeleton,
} from '../components/Primitives';
import { StatusBadge } from '../components/StatusBadge';
import { amberApi } from '../services/api';
import type { DetectionEvent } from '../types/amber';
import { formatUtcTimestamp } from '../utils/formatting';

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
      return 'border-[#45C99A]/35 bg-[#0B2920] text-[#45C99A]';
    case 'disconnected':
      return 'border-[#EF6262]/35 bg-[#331216] text-[#EF6262]';
    case 'simulated':
      return 'border-[#E7A93B]/35 bg-[#2C200B] text-[#F7D794]';
    case 'unavailable':
    default:
      return 'border-[#334457] bg-[#17212D] text-[#8998A9]';
  }
}

export function ComputerVisionPage() {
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
  const avgConfidence = useMemo(() => {
    if (filteredDetections.length === 0) return null;
    const sum = filteredDetections.reduce((acc, d) => acc + d.confidence, 0);
    return Math.round((sum / filteredDetections.length) * 100);
  }, [filteredDetections]);

  if (loading && detections.length === 0) {
    return (
      <div className="space-y-4">
        <SummaryCardsSkeleton />
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
          <SkeletonBlock className="h-64 rounded xl:col-span-2" />
          <SkeletonBlock className="h-64 rounded" />
        </div>
        <SkeletonBlock className="h-64 w-full rounded" />
      </div>
    );
  }

  return (
    <div data-testid="computer-vision-page" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#E7A93B]/30 bg-[#2C200B]/60 px-4 py-2.5 text-xs text-[#F7D794]">
        <div className="flex items-center gap-2">
          <Info className="h-4 w-4 shrink-0 text-[#E7A93B]" />
          <span>
            <strong>Phase 2 Interface Preparation:</strong> Live camera stream ingestion and
            real-time fire/smoke inference endpoints are awaiting backend integration. Persisted{' '}
            <code className="font-mono">cv_camera</code> events below are loaded from{' '}
            <code className="font-mono">GET /api/v1/detections</code>.
          </span>
        </div>
        <span className="font-mono text-[10px] text-[#E7A93B]">
          BaseFireDetector · Awaiting Phase 2 API
        </span>
      </div>

      {error && (
        <ErrorBanner title="CV Telemetry Error" message={error} onRetry={handleRetry} />
      )}

      {/* Summary Strip */}
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <div className="rounded border border-[#253241] bg-[#141C26] p-3.5">
          <div className="font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
            CV Detection Events
          </div>
          <div className="mt-1.5 font-display text-2xl font-bold text-[#45C99A] tabular-nums">
            {filteredDetections.length}
          </div>
          <div className="mt-0.5 font-mono text-[10px] text-[#8998A9]">
            {simulatedCount} simulated · {filteredDetections.length - simulatedCount} observed
          </div>
        </div>

        <div className="rounded border border-[#253241] bg-[#141C26] p-3.5">
          <div className="font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
            Derived Camera Sources
          </div>
          <div className="mt-1.5 font-display text-2xl font-bold text-[#EDF2F7] tabular-nums">
            {cameraSources.length}
          </div>
          <div className="mt-0.5 font-mono text-[10px] text-[#8998A9]">
            From persisted cv_camera metadata
          </div>
        </div>

        <div className="rounded border border-[#253241] bg-[#141C26] p-3.5">
          <div className="font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
            Mean Confidence
          </div>
          <div className="mt-1.5 font-display text-2xl font-bold text-[#E7A93B] tabular-nums">
            {avgConfidence !== null ? `${avgConfidence}%` : '—'}
          </div>
          <div className="mt-0.5 font-mono text-[10px] text-[#8998A9]">
            Across loaded cv_camera events
          </div>
        </div>

        <div className="rounded border border-[#253241] bg-[#141C26] p-3.5">
          <div className="font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
            Live Inference Stream
          </div>
          <div className="mt-1.5 font-display text-lg font-bold text-[#8998A9]">
            Unavailable
          </div>
          <div className="mt-0.5 font-mono text-[10px] text-[#8998A9]">
            Awaiting Phase 2 backend endpoint
          </div>
        </div>
      </div>

      {/* Camera Monitoring Staging + Source Status Legend */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="rounded border border-[#253241] bg-[#141C26] p-4 xl:col-span-2">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#253241] pb-2.5">
            <div className="flex items-center gap-2">
              <Camera className="h-4 w-4 text-[#45C99A]" />
              <h2 className="font-display text-sm font-semibold text-[#EDF2F7]">
                Camera Stream &amp; Inference Preview
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
              <span className="rounded border border-[#45C99A]/35 bg-[#0B2920] px-2 py-0.5 text-[#45C99A]">
                Connected: 0
              </span>
              <span className="rounded border border-[#EF6262]/35 bg-[#331216] px-2 py-0.5 text-[#EF6262]">
                Disconnected: 0
              </span>
              <span className="rounded border border-[#334457] bg-[#17212D] px-2 py-0.5 text-[#8998A9]">
                Unavailable
              </span>
              <span className="rounded border border-[#E7A93B]/35 bg-[#2C200B] px-2 py-0.5 text-[#F7D794]">
                Simulated: {cameraSources.filter((c) => c.status === 'simulated').length}
              </span>
            </div>
          </div>

          <div className="flex min-h-[210px] flex-col items-center justify-center rounded border border-dashed border-[#334457] bg-[#090D13] p-6 text-center">
            <VideoOff className="mb-2.5 h-6 w-6 text-[#8998A9]" />
            <p className="font-display text-sm font-semibold text-[#EDF2F7]">
              Live Camera Stream &amp; Bounding-Box Inference Unavailable
            </p>
            <p className="mt-1 max-w-lg text-xs text-[#8998A9]">
              Phase 2 camera ingestion and <code className="font-mono">BaseFireDetector</code>{' '}
              inference endpoints are not yet implemented on the backend. This panel is reserved
              for frame preview, image upload, and <code className="font-mono">bbox_xyxy</code>{' '}
              overlays once backend inference is connected.
            </p>
          </div>
        </div>

        {/* Camera Source Registry */}
        <div className="rounded border border-[#253241] bg-[#141C26] p-4">
          <div className="mb-3 flex items-center justify-between border-b border-[#253241] pb-2.5">
            <h2 className="font-display text-sm font-semibold text-[#EDF2F7]">
              Camera Sources
            </h2>
            <span className="font-mono text-[10px] text-[#8998A9]">
              {cameraSources.length} known
            </span>
          </div>

          {cameraSources.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#8998A9]">
              No <code className="font-mono">cv_camera</code> sources recorded yet.
            </div>
          ) : (
            <div className="space-y-2.5 text-xs">
              {cameraSources.map((cam) => (
                <div
                  key={cam.id}
                  className="rounded border border-[#253241] bg-[#101720] p-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-[#EDF2F7]">{cam.label}</span>
                    <span
                      className={`rounded border px-2 py-0.5 font-mono text-[10px] uppercase ${cameraStatusBadgeClass(cam.status)}`}
                    >
                      {cam.status}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center justify-between font-mono text-[10px] text-[#8998A9] tabular-nums">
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
      </div>

      {/* CV Detections Table + Inspector */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-sm font-semibold text-[#EDF2F7]">
              Persisted CV Camera Detections
            </h2>
            <label className="flex items-center gap-2 text-xs text-[#8998A9]">
              <span className="font-mono text-[10px] uppercase tracking-wider">Provenance:</span>
              <select
                aria-label="CV Provenance Filter"
                value={provenanceFilter}
                onChange={(e) =>
                  setProvenanceFilter(e.target.value as 'all' | 'observed' | 'simulated')
                }
                className="rounded border border-[#253241] bg-[#141C26] px-2.5 py-1 text-xs text-[#EDF2F7] focus:border-[#E7A93B] focus:outline-none"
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
            <div className="overflow-hidden rounded border border-[#253241] bg-[#141C26]">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#253241] bg-[#101720] font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
                    <tr>
                      <th className="px-4 py-2.5 font-medium">Classification</th>
                      <th className="px-4 py-2.5 font-medium">Camera Source</th>
                      <th className="px-4 py-2.5 font-medium">Location</th>
                      <th className="px-4 py-2.5 font-medium">Confidence</th>
                      <th className="px-4 py-2.5 font-medium">Provenance</th>
                      <th className="px-4 py-2.5 font-medium">Detected (UTC)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#253241] text-[#EDF2F7]">
                    {filteredDetections.map((det) => {
                      const isSelected = selectedDetection?.id === det.id;
                      return (
                        <tr
                          key={det.id}
                          onClick={() => setSelectedDetection(det)}
                          className={`cursor-pointer transition-colors ${
                            isSelected ? 'bg-[#17212D]' : 'hover:bg-[#17212D]/70'
                          }`}
                        >
                          <td className="px-4 py-2.5 font-medium text-[#45C99A]">
                            {getClassification(det)}
                          </td>
                          <td className="px-4 py-2.5 font-mono text-[11px] text-[#EDF2F7]">
                            {getCameraId(det)}
                          </td>
                          <td className="px-4 py-2.5 font-mono text-[11px] text-[#8998A9] tabular-nums">
                            {det.latitude.toFixed(4)}, {det.longitude.toFixed(4)}
                          </td>
                          <td className="px-4 py-2.5 font-mono tabular-nums">
                            {Math.round(det.confidence * 100)}%
                          </td>
                          <td className="px-4 py-2.5">
                            {det.is_simulated ? (
                              <StatusBadge value="simulated" tone="simulated" />
                            ) : (
                              <StatusBadge value="observed" tone="neutral" />
                            )}
                          </td>
                          <td className="px-4 py-2.5 font-mono text-[11px] text-[#8998A9] tabular-nums">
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
        <div>
          {selectedDetection ? (
            <div className="rounded border border-[#253241] bg-[#141C26] p-4 text-xs">
              <div className="mb-3 flex items-center justify-between border-b border-[#253241] pb-2.5">
                <div className="flex items-center gap-2">
                  <Eye className="h-4 w-4 text-[#45C99A]" />
                  <span className="font-display text-sm font-semibold text-[#EDF2F7]">
                    CV Detection Inspector
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedDetection(null)}
                  className="text-[#8998A9] hover:text-[#EDF2F7]"
                  aria-label="Close CV inspector"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mb-3 flex flex-wrap gap-1.5">
                <StatusBadge value={selectedDetection.source_type} tone="source" />
                <StatusBadge value={selectedDetection.processing_status} tone="status" />
                {selectedDetection.is_simulated ? (
                  <StatusBadge value="simulated" tone="simulated" />
                ) : (
                  <StatusBadge value="observed" tone="neutral" />
                )}
              </div>

              <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-[11px]">
                <div>
                  <dt className="font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
                    Camera Source
                  </dt>
                  <dd className="mt-0.5 font-mono text-[#EDF2F7]">
                    {getCameraId(selectedDetection)}
                  </dd>
                </div>
                <div>
                  <dt className="font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
                    Classification
                  </dt>
                  <dd className="mt-0.5 font-mono font-semibold text-[#45C99A]">
                    {getClassification(selectedDetection)}
                  </dd>
                </div>
                <div>
                  <dt className="font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
                    Location
                  </dt>
                  <dd className="mt-0.5 font-mono text-[#EDF2F7] tabular-nums">
                    {selectedDetection.latitude.toFixed(5)},{' '}
                    {selectedDetection.longitude.toFixed(5)}
                  </dd>
                </div>
                <div>
                  <dt className="font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
                    Confidence
                  </dt>
                  <dd className="mt-0.5 font-mono font-semibold text-[#E7A93B] tabular-nums">
                    {Math.round(selectedDetection.confidence * 100)}%
                  </dd>
                </div>
                <div className="col-span-2">
                  <dt className="font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
                    Detected (UTC)
                  </dt>
                  <dd className="mt-0.5 font-mono text-[#EDF2F7] tabular-nums">
                    {formatUtcTimestamp(selectedDetection.detected_at)}
                  </dd>
                </div>
              </dl>

              <div className="mt-3 border-t border-[#253241] pt-2.5">
                <div className="mb-1 font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
                  Evidence Payload
                </div>
                <pre className="max-h-36 overflow-auto rounded border border-[#253241] bg-[#090D13] p-2.5 font-mono text-[10px] text-[#EDF2F7]">
                  {JSON.stringify(selectedDetection.evidence, null, 2)}
                </pre>
              </div>

              <div className="mt-3 border-t border-[#253241] pt-2.5">
                <div className="mb-1 font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
                  Camera Metadata
                </div>
                <pre className="max-h-36 overflow-auto rounded border border-[#253241] bg-[#090D13] p-2.5 font-mono text-[10px] text-[#8998A9]">
                  {JSON.stringify(selectedDetection.metadata, null, 2)}
                </pre>
              </div>
            </div>
          ) : (
            <div className="rounded border border-[#253241] bg-[#141C26] p-4 text-xs text-[#8998A9]">
              <div className="flex items-center gap-2 font-display text-sm font-semibold text-[#EDF2F7]">
                <Eye className="h-4 w-4 text-[#45C99A]" />
                <span>CV Detection Inspector</span>
              </div>
              <p className="mt-2 leading-relaxed">
                Select any persisted <code className="font-mono">cv_camera</code> event to inspect
                camera identity, classification, confidence, evidence payload, and metadata.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
