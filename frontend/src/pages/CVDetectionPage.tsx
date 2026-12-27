import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { AlertTriangle, Camera, Cpu, MapPin, ShieldAlert, Upload } from 'lucide-react';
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
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#E7A93B]/30 bg-[#2C200B]/70 px-4 py-2.5 text-xs text-[#F7D794]">
        <div className="flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 shrink-0 text-[#E7A93B]" />
          <span>
            <strong>Candidate Detections Only:</strong> Camera CV outputs are unverified evidence
            with raw (uncalibrated) detector scores and never auto-create Incidents or Alerts.
          </span>
        </div>
        <span className="font-mono text-[11px] text-[#8998A9]">
          Separate from NASA FIRMS VIIRS
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 border-b border-[#253241] pb-2">
        <button
          type="button"
          onClick={() => setActiveView('inference')}
          aria-pressed={activeView === 'inference'}
          className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
            activeView === 'inference'
              ? 'border-[#E7A93B]/50 bg-[#2C200B] text-[#F7D794]'
              : 'border-transparent text-[#8998A9] hover:bg-[#141C26] hover:text-[#EDF2F7]'
          }`}
        >
          Inference &amp; Camera Detections
        </button>
        <button
          type="button"
          onClick={() => setActiveView('provenance')}
          aria-pressed={activeView === 'provenance'}
          className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
            activeView === 'provenance'
              ? 'border-[#E7A93B]/50 bg-[#2C200B] text-[#F7D794]'
              : 'border-transparent text-[#8998A9] hover:bg-[#141C26] hover:text-[#EDF2F7]'
          }`}
        >
          Event Provenance &amp; Camera Sources
        </button>
      </div>

      {activeView === 'provenance' ? (
        <CvEventProvenancePanel />
      ) : (
        <>
      <div className="rounded-md border border-[#253241] bg-[#141C26] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Cpu className="h-4 w-4 text-[#E7A93B]" />
            <h2 className="font-display text-sm font-semibold text-[#EDF2F7]">
              CV Inference Runtime & Model Registry
            </h2>
          </div>
          {statusLoading ? (
            <span className="font-mono text-[11px] text-[#8998A9]">Checking CV runtime...</span>
          ) : backendError ? (
            <span
              role="alert"
              className="rounded border border-[#EF6262]/40 bg-[#331216] px-2 py-0.5 font-mono text-[11px] text-[#FBCACA]"
            >
              CV Backend Unavailable: {backendError}
            </span>
          ) : (
            <span
              className={`rounded border px-2 py-0.5 font-mono text-[11px] ${
                isReady
                  ? 'border-[#45C99A]/35 bg-[#0B2920] text-[#45C99A]'
                  : 'border-[#E7A93B]/35 bg-[#2C200B] text-[#F7D794]'
              }`}
            >
              {isReady
                ? `Ready · ${cvHealth?.loaded_models_count} model loaded`
                : 'Awaiting ONNX Checkpoint (503 Guard Active)'}
            </span>
          )}
        </div>

        {models.length > 0 && (
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {models.map((m) => (
              <div
                key={m.model_name}
                className="rounded border border-[#253241] bg-[#101720] p-3 text-xs"
              >
                <div className="flex items-center justify-between font-medium text-[#EDF2F7]">
                  <span>{m.model_name}</span>
                  <span className="font-mono text-[11px] text-[#8998A9]">v{m.model_version}</span>
                </div>
                <div className="mt-1 font-mono text-[11px] text-[#8998A9]">
                  {m.architecture} · {m.input_size}px · smoke≥{m.calibrated_thresholds.smoke ?? 0.3} · fire≥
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
          className="space-y-3 rounded-md border border-[#253241] bg-[#141C26] p-4 text-xs"
        >
          <div className="flex items-center gap-2 border-b border-[#253241] pb-2.5">
            <Camera className="h-4 w-4 text-[#E7A93B]" />
            <h2 className="font-display text-sm font-semibold text-[#EDF2F7]">
              Camera Image Inference (POST /api/v1/cv/detect)
            </h2>
          </div>

          <label className="block">
            <span className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
              Camera Frame (.jpg, .jpeg, .png, .webp · max 10 MB)
            </span>
            <input
              type="file"
              aria-label="Camera image upload"
              accept=".jpg,.jpeg,.png,.webp"
              onChange={(e) => handleFileChange(e.target.files?.[0] ?? null)}
              className="w-full rounded border border-[#253241] bg-[#101720] p-2 text-xs text-[#EDF2F7]"
            />
          </label>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <label className="block">
              <span className="mb-1 block font-mono text-[10px] uppercase text-[#8998A9]">
                Camera ID (Optional)
              </span>
              <input
                value={cameraId}
                onChange={(e) => setCameraId(e.target.value)}
                className="w-full rounded border border-[#253241] bg-[#101720] px-2.5 py-1.5 text-xs text-[#EDF2F7]"
              />
            </label>
            <label className="block">
              <span className="mb-1 block font-mono text-[10px] uppercase text-[#8998A9]">
                Latitude (Optional)
              </span>
              <input
                placeholder="e.g. 21.1161"
                value={latitude}
                onChange={(e) => setLatitude(e.target.value)}
                className="w-full rounded border border-[#253241] bg-[#101720] px-2.5 py-1.5 font-mono text-xs text-[#EDF2F7]"
              />
            </label>
            <label className="block">
              <span className="mb-1 block font-mono text-[10px] uppercase text-[#8998A9]">
                Longitude (Optional)
              </span>
              <input
                placeholder="e.g. 72.6331"
                value={longitude}
                onChange={(e) => setLongitude(e.target.value)}
                className="w-full rounded border border-[#253241] bg-[#101720] px-2.5 py-1.5 font-mono text-xs text-[#EDF2F7]"
              />
            </label>
          </div>

          <div className="flex flex-wrap gap-4 text-[#8998A9]">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={persist}
                onChange={(e) => setPersist(e.target.checked)}
                className="rounded border-[#334457] bg-[#101720]"
              />
              <span>Persist to camera_detections</span>
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={isSimulated}
                onChange={(e) => setIsSimulated(e.target.checked)}
                className="rounded border-[#334457] bg-[#101720]"
              />
              <span>Mark as simulated / test upload</span>
            </label>
          </div>

          <button
            type="submit"
            disabled={!file || submitting}
            className="inline-flex items-center gap-2 rounded-md bg-[#E7A93B] px-3.5 py-2 text-xs font-semibold text-[#1F1402] hover:bg-[#f0b954] disabled:opacity-50"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>{submitting ? 'Running ONNX Inference...' : 'Run CV Detection'}</span>
          </button>

          {inferError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded border border-[#EF6262]/40 bg-[#331216] p-3 text-[#FBCACA]"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#EF6262]" />
              <span>{inferError}</span>
            </div>
          )}
        </form>

        <div className="rounded-md border border-[#253241] bg-[#141C26] p-4 text-xs">
          <h2 className="border-b border-[#253241] pb-2.5 font-display text-sm font-semibold text-[#EDF2F7]">
            Candidate Bounding-Box Preview
          </h2>
          {!previewUrl ? (
            <div className="flex h-56 items-center justify-center text-[#8998A9]">
              Select a camera image to run inference and inspect candidate boxes.
            </div>
          ) : (
            <div className="relative mt-3 overflow-hidden rounded border border-[#253241] bg-[#090D13]">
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
                    const color = d.label === 'fire' ? '#EF6262' : '#E7A93B';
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
            <div className="mt-3 space-y-1.5 font-mono text-[11px] text-[#8998A9]">
              <div className="text-[#EDF2F7]">
                Class: <strong className="uppercase">{result.predicted_class}</strong> · Raw Score:{' '}
                <strong>{(result.raw_confidence * 100).toFixed(1)}%</strong> ·{' '}
                {result.detections.length} box(es)
              </div>
              <div>
                {result.model_name} v{result.model_version} · {result.inference_duration_ms} ms ·{' '}
                {formatUtcTimestamp(result.processed_at)}
              </div>
              <div className="text-[#F7D794]">{result.confidence_note}</div>
            </div>
          )}
        </div>
      </div>

      <div className="rounded-md border border-[#253241] bg-[#141C26] p-4 text-xs">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3 border-b border-[#253241] pb-3">
          <div>
            <h2 className="font-display text-sm font-semibold text-[#EDF2F7]">
              Persisted Camera Detections
            </h2>
            <p className="text-[11px] text-[#8998A9]">
              Stored in camera_detections · Separate from NASA FIRMS &amp; Incidents
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <select
              aria-label="Filter by class"
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="rounded border border-[#253241] bg-[#101720] px-2 py-1 text-[#EDF2F7]"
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
              className="rounded border border-[#253241] bg-[#101720] px-2 py-1 font-mono text-[#EDF2F7]"
            />
            <input
              type="text"
              aria-label="Filter by camera"
              placeholder="Camera ID..."
              value={cameraFilter}
              onChange={(e) => setCameraFilter(e.target.value)}
              className="w-28 rounded border border-[#253241] bg-[#101720] px-2 py-1 text-[#EDF2F7]"
            />
            <select
              aria-label="Filter by review status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded border border-[#253241] bg-[#101720] px-2 py-1 text-[#EDF2F7]"
            >
              <option value="all">All Statuses</option>
              <option value="received">Received</option>
              <option value="validated">Validated</option>
              <option value="reviewed">Reviewed</option>
            </select>
          </div>
        </div>

        {filteredRecords.length === 0 ? (
          <div className="py-6 text-center text-[#8998A9]">
            No persisted camera detections match the current filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#253241] bg-[#101720] font-mono text-[10px] uppercase text-[#8998A9]">
                <tr>
                  <th className="px-3 py-2">Camera</th>
                  <th className="px-3 py-2">Candidate Class</th>
                  <th className="px-3 py-2">Raw Score</th>
                  <th className="px-3 py-2">Coordinates</th>
                  <th className="px-3 py-2">Model</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Processed (UTC)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#253241]">
                {filteredRecords.map((rec) => (
                  <tr
                    key={rec.id}
                    onClick={() => void handleInspectRecord(rec.id)}
                    className="cursor-pointer hover:bg-[#17212D]"
                  >
                    <td className="px-3 py-2 font-mono text-[#EDF2F7]">
                      {rec.camera_id ?? 'unspecified'}
                    </td>
                    <td className="px-3 py-2 uppercase">
                      <span
                        className={
                          rec.predicted_class === 'fire'
                            ? 'font-semibold text-[#EF6262]'
                            : rec.predicted_class === 'smoke'
                              ? 'font-semibold text-[#E7A93B]'
                              : 'text-[#8998A9]'
                        }
                      >
                        {rec.predicted_class}
                      </span>
                    </td>
                    <td className="px-3 py-2 font-mono tabular-nums">
                      {(rec.raw_confidence * 100).toFixed(1)}%
                    </td>
                    <td className="px-3 py-2 font-mono text-[11px] text-[#8998A9]">
                      {rec.latitude !== null && rec.longitude !== null ? (
                        <span className="inline-flex items-center gap-1 text-[#22d3ee]">
                          <MapPin className="h-3 w-3" />
                          {rec.latitude.toFixed(4)}, {rec.longitude.toFixed(4)}
                        </span>
                      ) : (
                        'No location'
                      )}
                    </td>
                    <td className="px-3 py-2 font-mono text-[11px] text-[#8998A9]">
                      {rec.model_name} v{rec.model_version}
                    </td>
                    <td className="px-3 py-2 font-mono text-[11px] text-[#8998A9]">
                      {rec.processing_status}
                      {rec.is_simulated ? ' [SIM]' : ''}
                    </td>
                    <td className="px-3 py-2 font-mono text-[11px] text-[#8998A9]">
                      {formatUtcTimestamp(rec.processed_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {selectedRecord && (
          <div className="mt-4 rounded border border-[#334457] bg-[#101720] p-3 font-mono text-[11px]">
            <div className="mb-1 flex items-center justify-between text-[#EDF2F7]">
              <span>
                Detection Detail: {selectedRecord.id} ({selectedRecord.image_reference})
              </span>
              <button
                type="button"
                onClick={() => setSelectedRecord(null)}
                className="text-[#8998A9] hover:text-[#EDF2F7]"
              >
                Close
              </button>
            </div>
            <div className="text-[#8998A9]">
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
