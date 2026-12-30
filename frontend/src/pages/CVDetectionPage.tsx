import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Camera,
  Cpu,
  Database,
  MapPin,
  ShieldAlert,
  Upload,
} from 'lucide-react';
import { CvEventProvenancePanel } from '../components/CvEventProvenancePanel';
import { amberApi } from '../services/api';
import type {
  CameraDetectionRecord,
  CVDetectResponse,
  CVHealthStatus,
  CVModelInfo,
} from '../types/amber';
import { formatUtcTimestamp } from '../utils/formatting';

const ALLOWED_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp'];
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

const FIELD_LABEL_CLASSES = 'mb-1.5 block font-mono text-[9.5px] uppercase tracking-[0.14em] text-ink-faint';

interface CVDetectionPageProps {
  cameraDetections?: CameraDetectionRecord[];
  onRefreshDashboard: () => void;
}

export function CVDetectionPage({
  cameraDetections: initialDetections = [],
  onRefreshDashboard,
}: CVDetectionPageProps) {
  const [cvHealth, setCvHealth] = useState<CVHealthStatus | null>(null);
  const [models, setModels] = useState<CVModelInfo[]>([]);
  const [backendError, setBackendError] = useState<string | null>(null);
  const [statusLoading, setStatusLoading] = useState<boolean>(true);
  const [activeView, setActiveView] = useState<'inference' | 'provenance'>('inference');

  const [records, setRecords] = useState<CameraDetectionRecord[]>(initialDetections);
  const [selectedRecord, setSelectedRecord] = useState<CameraDetectionRecord | null>(null);

  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [cameraId, setCameraId] = useState('cam-tower-01');
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [persist, setPersist] = useState(true);
  const [isSimulated, setIsSimulated] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<CVDetectResponse | null>(null);
  const [inferError, setInferError] = useState<string | null>(null);

  // Filters for persisted camera detections
  const [classFilter, setClassFilter] = useState<string>('all');
  const [dateFilter, setDateFilter] = useState<string>('');
  const [cameraFilter, setCameraFilter] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  const loadCvState = async () => {
    setStatusLoading(true);
    setBackendError(null);
    try {
      const [h, m, list] = await Promise.all([
        amberApi.getCvHealth(),
        amberApi.getCvModels(),
        amberApi.getCvDetections({ limit: 100 }),
      ]);
      setCvHealth(h);
      setModels(m);
      setRecords(list);
    } catch (err) {
      setBackendError(err instanceof Error ? err.message : 'CV backend unavailable');
    } finally {
      setStatusLoading(false);
    }
  };

  useEffect(() => {
    void loadCvState();
  }, []);

  useEffect(() => {
    if (!file) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const validateFile = (selected: File): string | null => {
    const lower = selected.name.toLowerCase();
    if (!ALLOWED_EXTENSIONS.some((ext) => lower.endsWith(ext))) {
      return `Unsupported file type. Allowed formats: ${ALLOWED_EXTENSIONS.join(', ')}`;
    }
    if (selected.size === 0 || selected.size > MAX_UPLOAD_BYTES) {
      return `Image size must be between 1 byte and ${MAX_UPLOAD_BYTES.toLocaleString()} bytes (10 MB).`;
    }
    return null;
  };

  const handleFileChange = (selected: File | null) => {
    setInferError(null);
    setResult(null);
    if (!selected) {
      setFile(null);
      return;
    }
    const err = validateFile(selected);
    if (err) {
      setFile(null);
      setInferError(err);
      return;
    }
    setFile(selected);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!file) return;
    const validationErr = validateFile(file);
    if (validationErr) {
      setInferError(validationErr);
      return;
    }
    setSubmitting(true);
    setInferError(null);
    setResult(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      if (cameraId.trim()) fd.append('camera_id', cameraId.trim());
      if (latitude.trim() !== '') fd.append('latitude', latitude.trim());
      if (longitude.trim() !== '') fd.append('longitude', longitude.trim());
      fd.append('persist', String(persist));
      fd.append('is_simulated', String(isSimulated));

      const res = await amberApi.detectCv(fd);
      setResult(res);
      if (res.detection_id) {
        await loadCvState();
        onRefreshDashboard();
      }
    } catch (err) {
      setInferError(err instanceof Error ? err.message : 'CV inference failed');
    } finally {
      setSubmitting(false);
    }
  };

  const filteredRecords = useMemo(() => {
    return records.filter((rec) => {
      if (classFilter !== 'all' && rec.predicted_class !== classFilter) return false;
      if (statusFilter !== 'all' && rec.processing_status !== statusFilter) return false;
      if (
        cameraFilter.trim() &&
        !(rec.camera_id ?? '').toLowerCase().includes(cameraFilter.trim().toLowerCase())
      ) {
        return false;
      }
      if (dateFilter) {
        const day = (rec.captured_at ?? rec.processed_at).slice(0, 10);
        if (day !== dateFilter) return false;
      }
      return true;
    });
  }, [records, classFilter, statusFilter, cameraFilter, dateFilter]);

  const handleInspectRecord = async (id: string) => {
    try {
      const detail = await amberApi.getCvDetectionById(id);
      setSelectedRecord(detail);
    } catch {
      const local = records.find((r) => r.id === id) ?? null;
      setSelectedRecord(local);
    }
  };

  const isReady = cvHealth?.status === 'ready';

  return (
    <div className="space-y-4">
      <div className="amber-panel flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs leading-5 text-sun">
        <div className="flex items-start gap-2.5">
          <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-gold/30 bg-gold/10 text-gold">
            <ShieldAlert aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.9} />
          </span>
          <span>
            <strong className="font-semibold text-ink">Candidate Detections Only:</strong> Camera
            CV outputs are unverified evidence with raw (uncalibrated) detector scores and never
            auto-create Incidents or Alerts.
          </span>
        </div>
        <span className="rounded-full border border-line/70 bg-white/[0.03] px-2.5 py-1 font-mono text-[10px] text-ink-faint">
          Separate from NASA FIRMS VIIRS
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[#382B24] bg-[#181311]/90 p-1.5">
        <button
          type="button"
          onClick={() => setActiveView('inference')}
          aria-pressed={activeView === 'inference'}
          className={`cursor-pointer rounded-xl border px-3.5 py-2 text-xs font-medium transition-[background-color,border-color,color,box-shadow] duration-300 ease-out-expo focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sun ${
            activeView === 'inference'
              ? 'border-[#E7A93B]/35 bg-[linear-gradient(135deg,rgba(231,169,59,0.17),rgba(255,107,94,0.07))] text-[#E7A93B] shadow-[0_12px_28px_-20px_rgba(231,169,59,0.7),inset_0_1px_0_rgba(255,236,200,0.08)]'
              : 'border-transparent text-ink-muted hover:bg-white/[0.045] hover:text-ink'
          }`}
        >
          Inference &amp; Camera Detections
        </button>
        <button
          type="button"
          onClick={() => setActiveView('provenance')}
          aria-pressed={activeView === 'provenance'}
          className={`cursor-pointer rounded-xl border px-3.5 py-2 text-xs font-medium transition-[background-color,border-color,color,box-shadow] duration-300 ease-out-expo focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sun ${
            activeView === 'provenance'
              ? 'border-[#E7A93B]/35 bg-[linear-gradient(135deg,rgba(231,169,59,0.17),rgba(255,107,94,0.07))] text-[#E7A93B] shadow-[0_12px_28px_-20px_rgba(231,169,59,0.7),inset_0_1px_0_rgba(255,236,200,0.08)]'
              : 'border-transparent text-ink-muted hover:bg-white/[0.045] hover:text-ink'
          }`}
        >
          Event Provenance &amp; Camera Sources
        </button>
      </div>

      {activeView === 'provenance' ? (
        <CvEventProvenancePanel />
      ) : (
        <>
          <div className="amber-panel p-4">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-gold/30 bg-gold/10 text-gold shadow-[inset_0_1px_0_rgba(255,236,200,0.12)]">
                  <Cpu aria-hidden="true" className="h-4 w-4" strokeWidth={1.9} />
                </span>
                <h2 className="font-display text-[15px] font-semibold tracking-[-0.01em] text-ink">
                  CV Inference Runtime &amp; Model Registry
                </h2>
              </div>
              {statusLoading ? (
                <span className="font-mono text-[11px] text-ink-faint">
                  Checking CV runtime...
                </span>
              ) : backendError ? (
                <span
                  role="alert"
                  className="rounded-full border border-crimson/40 bg-crimson/10 px-2.5 py-1 font-mono text-[11px] text-[#ffc2c9]"
                >
                  CV Backend Unavailable: {backendError}
                </span>
              ) : (
                <span
                  className={`rounded-full border px-2.5 py-1 font-mono text-[11px] ${
                    isReady
                      ? 'border-mint/35 bg-mint/10 text-mint'
                      : 'border-gold/35 bg-gold/10 text-sun'
                  }`}
                >
                  {isReady
                    ? `Ready · ${cvHealth?.loaded_models_count} model loaded`
                    : 'Awaiting ONNX Checkpoint (503 Guard Active)'}
                </span>
              )}
            </div>

            {models.length > 0 && (
              <div className="mt-3.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {models.map((m) => (
                  <div
                    key={m.model_name}
                    className="amber-subpanel p-3 text-xs transition-colors duration-300 hover:border-line-strong"
                  >
                    <div className="flex items-center justify-between gap-2 font-medium text-ink">
                      <span>{m.model_name}</span>
                      <span className="font-mono text-[11px] text-ink-faint">
                        v{m.model_version}
                      </span>
                    </div>
                    <div className="mt-1 font-mono text-[11px] leading-4 text-ink-muted">
                      {m.architecture} · {m.input_size}px · smoke≥
                      {m.calibrated_thresholds.smoke ?? 0.3} · fire≥
                      {m.calibrated_thresholds.fire ?? 0.3} ·{' '}
                      {m.checkpoint_present ? 'Loaded' : 'Missing .onnx'}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <form
              onSubmit={(e) => void handleSubmit(e)}
              className="amber-panel min-w-0 space-y-4 p-4 text-xs"
            >
              <div className="flex items-center gap-2.5 border-b border-line/60 pb-3">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-coral/30 bg-coral/10 text-coral">
                  <Camera aria-hidden="true" className="h-4 w-4" strokeWidth={1.9} />
                </span>
                <h2 className="font-display text-[15px] font-semibold tracking-[-0.01em] text-ink">
                  Camera Image Inference (POST /api/v1/cv/detect)
                </h2>
              </div>

              <label className="block">
                <span className={FIELD_LABEL_CLASSES}>
                  Camera Frame (.jpg, .jpeg, .png, .webp · max 10 MB)
                </span>
                <input
                  type="file"
                  aria-label="Camera image upload"
                  accept=".jpg,.jpeg,.png,.webp"
                  onChange={(e) => handleFileChange(e.target.files?.[0] ?? null)}
                  className="w-full"
                />
              </label>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <label className="block">
                  <span className={FIELD_LABEL_CLASSES}>Camera ID (Optional)</span>
                  <input
                    value={cameraId}
                    onChange={(e) => setCameraId(e.target.value)}
                    className="w-full"
                  />
                </label>
                <label className="block">
                  <span className={FIELD_LABEL_CLASSES}>Latitude (Optional)</span>
                  <input
                    placeholder="e.g. 21.1161"
                    value={latitude}
                    onChange={(e) => setLatitude(e.target.value)}
                    className="w-full font-mono tabular-nums"
                  />
                </label>
                <label className="block">
                  <span className={FIELD_LABEL_CLASSES}>Longitude (Optional)</span>
                  <input
                    placeholder="e.g. 72.6331"
                    value={longitude}
                    onChange={(e) => setLongitude(e.target.value)}
                    className="w-full font-mono tabular-nums"
                  />
                </label>
              </div>

              <div className="flex flex-wrap gap-2.5 text-ink-muted">
                <label className="amber-subpanel flex cursor-pointer items-center gap-2.5 px-3 py-2.5 transition-colors duration-300 hover:border-line-strong">
                  <input
                    type="checkbox"
                    checked={persist}
                    onChange={(e) => setPersist(e.target.checked)}
                    className="h-3.5 w-3.5"
                  />
                  <span>Persist to camera_detections</span>
                </label>
                <label className="amber-subpanel flex cursor-pointer items-center gap-2.5 px-3 py-2.5 transition-colors duration-300 hover:border-line-strong">
                  <input
                    type="checkbox"
                    checked={isSimulated}
                    onChange={(e) => setIsSimulated(e.target.checked)}
                    className="h-3.5 w-3.5"
                  />
                  <span>Mark as simulated / test upload</span>
                </label>
              </div>

              <button
                type="submit"
                disabled={!file || submitting}
                className="btn-sheen btn-solar inline-flex h-10 cursor-pointer items-center gap-2 rounded-full border px-4 text-xs font-semibold transition-[translate,scale,box-shadow,filter] duration-300 ease-out-expo hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sun disabled:pointer-events-none disabled:opacity-50"
              >
                <Upload aria-hidden="true" className="h-3.5 w-3.5" />
                <span>{submitting ? 'Running ONNX Inference...' : 'Run CV Detection'}</span>
              </button>

              {inferError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-crimson/40 bg-crimson/10 p-3 text-[#ffc9d0]"
                >
                  <AlertTriangle
                    aria-hidden="true"
                    className="mt-0.5 h-4 w-4 shrink-0 text-crimson"
                  />
                  <span>{inferError}</span>
                </div>
              )}
            </form>

            <div className="amber-panel min-w-0 p-4 text-xs">
              <h2 className="border-b border-line/60 pb-3 font-display text-[15px] font-semibold tracking-[-0.01em] text-ink">
                Candidate Bounding-Box Preview
              </h2>
              {!previewUrl ? (
                <div className="mt-3 flex h-56 flex-col items-center justify-center rounded-xl border border-dashed border-line-strong/60 bg-[#100817]/60 px-4 text-center text-ink-faint">
                  <Camera aria-hidden="true" className="mb-2 h-5 w-5 text-ink-faint/70" />
                  <span>Select a camera image to run inference and inspect candidate boxes.</span>
                </div>
              ) : (
                <div className="relative mt-3 overflow-hidden rounded-xl border border-line/70 bg-[#100817]">
                  <img src={previewUrl} alt="CV preview" className="max-h-72 w-full object-contain" />
                  {result && (
                    <svg
                      data-testid="cv-bbox-overlay"
                      viewBox={`0 0 ${result.image_width} ${result.image_height}`}
                      className="pointer-events-none absolute inset-0 h-full w-full"
                      preserveAspectRatio="xMidYMid meet"
                    >
                      {result.detections.map((d, idx) => {
                        const [x1, y1, x2, y2] = d.bbox_xyxy;
                        const color = d.label === 'fire' ? '#FF4D6D' : '#FFE3A3';
                        return (
                          <g key={idx}>
                            <rect
                              x={x1}
                              y={y1}
                              width={Math.max(1, x2 - x1)}
                              height={Math.max(1, y2 - y1)}
                              fill="none"
                              stroke={color}
                              strokeWidth={Math.max(2, result.image_width * 0.004)}
                            />
                            <text
                              x={x1 + 4}
                              y={Math.max(14, y1 - 4)}
                              fill={color}
                              fontSize={Math.max(12, result.image_width * 0.025)}
                              fontWeight="bold"
                            >
                              {d.label} {(d.confidence * 100).toFixed(0)}%
                            </text>
                          </g>
                        );
                      })}
                    </svg>
                  )}
                </div>
              )}

              {result && (
                <div className="mt-3.5 space-y-1.5 rounded-xl border border-line/60 bg-[#100817]/70 p-3 font-mono text-[11px] leading-5 text-ink-faint">
                  <div className="text-ink">
                    Class: <strong className="uppercase">{result.predicted_class}</strong> · Raw
                    Score: <strong>{(result.raw_confidence * 100).toFixed(1)}%</strong> ·{' '}
                    {result.detections.length} box(es)
                  </div>
                  <div>
                    {result.model_name} v{result.model_version} · {result.inference_duration_ms}{' '}
                    ms · {formatUtcTimestamp(result.processed_at)}
                  </div>
                  <div className="text-sun">{result.confidence_note}</div>
                </div>
              )}
            </div>
          </div>

          <div className="amber-panel p-4 text-xs">
            <div className="mb-3.5 flex flex-wrap items-center justify-between gap-3 border-b border-line/60 pb-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-mint/30 bg-mint/10 text-mint">
                  <Database aria-hidden="true" className="h-4 w-4" strokeWidth={1.9} />
                </span>
                <div>
                  <h2 className="font-display text-[15px] font-semibold tracking-[-0.01em] text-ink">
                    Persisted Camera Detections
                  </h2>
                  <p className="font-mono text-[10px] text-ink-faint">
                    Stored in camera_detections · Separate from NASA FIRMS &amp; Incidents
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <select
                  aria-label="Filter by class"
                  value={classFilter}
                  onChange={(e) => setClassFilter(e.target.value)}
                >
                  <option value="all">All Classes</option>
                  <option value="fire">Fire</option>
                  <option value="smoke">Smoke</option>
                  <option value="none">None</option>
                </select>
                <input
                  type="date"
                  aria-label="Filter by date"
                  value={dateFilter}
                  onChange={(e) => setDateFilter(e.target.value)}
                  className="font-mono tabular-nums"
                />
                <input
                  type="text"
                  aria-label="Filter by camera"
                  placeholder="Camera ID..."
                  value={cameraFilter}
                  onChange={(e) => setCameraFilter(e.target.value)}
                  className="w-28"
                />
                <select
                  aria-label="Filter by review status"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                >
                  <option value="all">All Statuses</option>
                  <option value="received">Received</option>
                  <option value="validated">Validated</option>
                  <option value="reviewed">Reviewed</option>
                </select>
              </div>
            </div>

            {filteredRecords.length === 0 ? (
              <div className="py-7 text-center text-ink-faint">
                No persisted camera detections match the current filters.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-line/60">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-line/60 bg-[#170c24]/70 font-mono text-[9.5px] uppercase tracking-[0.14em] text-ink-faint">
                    <tr>
                      <th className="whitespace-nowrap px-3.5 py-2.5 font-medium">Camera</th>
                      <th className="whitespace-nowrap px-3.5 py-2.5 font-medium">
                        Candidate Class
                      </th>
                      <th className="whitespace-nowrap px-3.5 py-2.5 font-medium">Raw Score</th>
                      <th className="whitespace-nowrap px-3.5 py-2.5 font-medium">Coordinates</th>
                      <th className="whitespace-nowrap px-3.5 py-2.5 font-medium">Model</th>
                      <th className="whitespace-nowrap px-3.5 py-2.5 font-medium">Status</th>
                      <th className="whitespace-nowrap px-3.5 py-2.5 font-medium">
                        Processed (UTC)
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line/45 text-ink">
                    {filteredRecords.map((rec) => (
                      <tr
                        key={rec.id}
                        onClick={() => void handleInspectRecord(rec.id)}
                        className="cursor-pointer transition-colors duration-200 hover:bg-white/[0.035]"
                      >
                        <td className="whitespace-nowrap px-3.5 py-3 font-mono text-ink">
                          {rec.camera_id ?? 'unspecified'}
                        </td>
                        <td className="whitespace-nowrap px-3.5 py-3 uppercase">
                          <span
                            className={
                              rec.predicted_class === 'fire'
                                ? 'font-semibold text-coral'
                                : rec.predicted_class === 'smoke'
                                  ? 'font-semibold text-sun'
                                  : 'text-ink-faint'
                            }
                          >
                            {rec.predicted_class}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-3.5 py-3 font-mono tabular-nums">
                          {(rec.raw_confidence * 100).toFixed(1)}%
                        </td>
                        <td className="whitespace-nowrap px-3.5 py-3 font-mono text-[11px] text-ink-faint">
                          {rec.latitude !== null && rec.longitude !== null ? (
                            <span className="inline-flex items-center gap-1 text-periwinkle">
                              <MapPin aria-hidden="true" className="h-3 w-3" />
                              {rec.latitude.toFixed(4)}, {rec.longitude.toFixed(4)}
                            </span>
                          ) : (
                            'No location'
                          )}
                        </td>
                        <td className="whitespace-nowrap px-3.5 py-3 font-mono text-[11px] text-ink-faint">
                          {rec.model_name} v{rec.model_version}
                        </td>
                        <td className="whitespace-nowrap px-3.5 py-3 font-mono text-[11px] text-ink-faint">
                          {rec.processing_status}
                          {rec.is_simulated ? ' [SIM]' : ''}
                        </td>
                        <td className="whitespace-nowrap px-3.5 py-3 font-mono text-[11px] text-ink-faint tabular-nums">
                          {formatUtcTimestamp(rec.processed_at)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {selectedRecord && (
              <div className="amber-subpanel mt-4 p-3.5 font-mono text-[11px]">
                <div className="mb-1.5 flex items-center justify-between gap-3 text-ink">
                  <span className="font-semibold">
                    Detection Detail: {selectedRecord.id} ({selectedRecord.image_reference})
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedRecord(null)}
                    className="rounded-full border border-line/70 px-2.5 py-0.5 text-ink-faint transition-colors hover:border-sun/40 hover:text-ink"
                  >
                    Close
                  </button>
                </div>
                <div className="leading-5 text-ink-faint">
                  Boxes: {selectedRecord.detections_json.length} · Inference:{' '}
                  {selectedRecord.inference_duration_ms} ms · Linked Event:{' '}
                  {selectedRecord.detection_event_id ?? 'None'}
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
