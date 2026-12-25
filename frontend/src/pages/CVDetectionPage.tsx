import { useEffect, useState, type FormEvent } from 'react';
import { AlertTriangle, Camera, Cpu, Upload } from 'lucide-react';
import { amberApi } from '../services/api';
import type {
  CVImageInferenceResponse,
  CVModelInfo,
  DetectionEvent,
} from '../types/amber';
import { formatUtcTimestamp } from '../utils/formatting';

interface CVDetectionPageProps {
  detections: DetectionEvent[];
  onRefreshDashboard: () => void;
}

export function CVDetectionPage({
  detections,
  onRefreshDashboard,
}: CVDetectionPageProps) {
  const [models, setModels] = useState<CVModelInfo[]>([]);
  const [modelsError, setModelsError] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [cameraId, setCameraId] = useState('cam-tower-01');
  const [latitude, setLatitude] = useState('22.5726');
  const [longitude, setLongitude] = useState('88.3639');
  const [persist, setPersist] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<CVImageInferenceResponse | null>(null);
  const [inferError, setInferError] = useState<string | null>(null);

  useEffect(() => {
    amberApi
      .getCvModels()
      .then(setModels)
      .catch((err) =>
        setModelsError(err instanceof Error ? err.message : 'Failed to query CV models')
      );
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

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!file) return;
    setSubmitting(true);
    setInferError(null);
    setResult(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('camera_id', cameraId);
      fd.append('latitude', latitude);
      fd.append('longitude', longitude);
      fd.append('persist', String(persist));
      fd.append('is_simulated', 'true');
      const res = await amberApi.detectCvImage(fd);
      setResult(res);
      if (res.persisted_detection_event_id) {
        onRefreshDashboard();
      }
    } catch (err) {
      setInferError(err instanceof Error ? err.message : 'CV inference failed');
    } finally {
      setSubmitting(false);
    }
  };

  const cvEvents = detections.filter((d) => d.source_type === 'cv_camera');
  const anyCheckpointPresent = models.some((m) => m.checkpoint_present);

  return (
    <div className="space-y-4">
      <div className="rounded-md border border-[#253241] bg-[#141C26] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Cpu className="h-4 w-4 text-[#E7A93B]" />
            <h2 className="font-display text-sm font-semibold text-[#EDF2F7]">
              ONNX Runtime Model Registry
            </h2>
          </div>
          <span
            className={`rounded border px-2 py-0.5 font-mono text-[11px] ${
              anyCheckpointPresent
                ? 'border-[#45C99A]/35 bg-[#0B2920] text-[#45C99A]'
                : 'border-[#E7A93B]/35 bg-[#2C200B] text-[#F7D794]'
            }`}
          >
            {anyCheckpointPresent ? 'ONNX Weights Ready' : 'Awaiting T2.1/T2.2 Weights (503 Guard Active)'}
          </span>
        </div>

        {modelsError ? (
          <p className="mt-2 text-xs text-[#EF6262]">{modelsError}</p>
        ) : models.length === 0 ? (
          <p className="mt-2 text-xs text-[#8998A9]">
            No ONNX model manifests found in <code className="text-[#EDF2F7]">models/configs/</code>.
            Inference requests return HTTP 503 <code className="text-[#EDF2F7]">MODEL_NOT_LOADED</code> rather than simulated detections.
          </p>
        ) : (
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
                  {m.architecture} · {m.input_size}px ·{' '}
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
              Image Fire & Smoke Inference
            </h2>
          </div>

          <label className="block">
            <span className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
              Camera Frame (.jpg, .png, .webp)
            </span>
            <input
              type="file"
              accept=".jpg,.jpeg,.png,.webp"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              className="w-full rounded border border-[#253241] bg-[#101720] p-2 text-xs text-[#EDF2F7]"
            />
          </label>

          <div className="grid grid-cols-3 gap-2">
            <label className="block">
              <span className="mb-1 block font-mono text-[10px] uppercase text-[#8998A9]">
                Camera ID
              </span>
              <input
                value={cameraId}
                onChange={(e) => setCameraId(e.target.value)}
                className="w-full rounded border border-[#253241] bg-[#101720] px-2.5 py-1.5 text-xs text-[#EDF2F7]"
              />
            </label>
            <label className="block">
              <span className="mb-1 block font-mono text-[10px] uppercase text-[#8998A9]">
                Latitude
              </span>
              <input
                value={latitude}
                onChange={(e) => setLatitude(e.target.value)}
                className="w-full rounded border border-[#253241] bg-[#101720] px-2.5 py-1.5 font-mono text-xs text-[#EDF2F7]"
              />
            </label>
            <label className="block">
              <span className="mb-1 block font-mono text-[10px] uppercase text-[#8998A9]">
                Longitude
              </span>
              <input
                value={longitude}
                onChange={(e) => setLongitude(e.target.value)}
                className="w-full rounded border border-[#253241] bg-[#101720] px-2.5 py-1.5 font-mono text-xs text-[#EDF2F7]"
              />
            </label>
          </div>

          <label className="flex items-center gap-2 text-[#8998A9]">
            <input
              type="checkbox"
              checked={persist}
              onChange={(e) => setPersist(e.target.checked)}
              className="rounded border-[#334457] bg-[#101720]"
            />
            <span>Persist result as unverified DetectionEvent (source_type=cv_camera)</span>
          </label>

          <button
            type="submit"
            disabled={!file || submitting}
            className="inline-flex items-center gap-2 rounded-md bg-[#E7A93B] px-3.5 py-2 text-xs font-semibold text-[#1F1402] hover:bg-[#f0b954] disabled:opacity-50"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>{submitting ? 'Running Inference...' : 'Run CV Inference'}</span>
          </button>

          {inferError && (
            <div className="flex items-start gap-2 rounded border border-[#EF6262]/40 bg-[#331216] p-3 text-[#FBCACA]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#EF6262]" />
              <span>{inferError}</span>
            </div>
          )}
        </form>

        <div className="rounded-md border border-[#253241] bg-[#141C26] p-4 text-xs">
          <h2 className="border-b border-[#253241] pb-2.5 font-display text-sm font-semibold text-[#EDF2F7]">
            Detection Preview
          </h2>
          {!previewUrl ? (
            <div className="flex h-56 items-center justify-center text-[#8998A9]">
              Select a camera image to preview bounding boxes.
            </div>
          ) : (
            <div className="relative mt-3 overflow-hidden rounded border border-[#253241] bg-[#090D13]">
              <img src={previewUrl} alt="CV preview" className="max-h-72 w-full object-contain" />
              {result && (
                <svg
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
            <div className="mt-3 space-y-1 font-mono text-[11px] text-[#8998A9]">
              <div>
                {result.model_name} v{result.model_version} · {result.inference_latency_ms} ms ·{' '}
                {result.detections.length} detections
              </div>
              <div className="text-[#F7D794]">{result.confidence_note}</div>
            </div>
          )}
        </div>
      </div>

      <div className="rounded-md border border-[#253241] bg-[#141C26] p-4 text-xs">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="font-display text-sm font-semibold text-[#EDF2F7]">
            Persisted CV Camera Events
          </h2>
          <span className="font-mono text-[11px] text-[#8998A9]">{cvEvents.length} events</span>
        </div>
        {cvEvents.length === 0 ? (
          <p className="text-[#8998A9]">No cv_camera detection events recorded yet.</p>
        ) : (
          <div className="divide-y divide-[#253241]">
            {cvEvents.slice(0, 10).map((ev) => (
              <div key={ev.id} className="flex items-center justify-between py-2 font-mono text-[11px]">
                <span className="text-[#EDF2F7]">
                  {ev.id.slice(0, 8)} · conf {(ev.confidence * 100).toFixed(1)}%
                </span>
                <span className="text-[#8998A9]">{formatUtcTimestamp(ev.detected_at)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
