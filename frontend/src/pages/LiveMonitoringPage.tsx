import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CameraOff,
  Play,
  Radio,
  Square,
  Video,
} from 'lucide-react';
import { amberApi } from '../services/api';
import type {
  CameraDetectionRecord,
  LiveFrameInferResponse,
  LiveSessionRead,
  RTSPStatusResponse,
} from '../types/amber';
import { formatUtcTimestamp } from '../utils/formatting';

interface LiveMonitoringPageProps {
  onRefreshDashboard: () => void;
}

type MonitorState =
  | 'disconnected'
  | 'no_detection'
  | 'candidate_smoke'
  | 'candidate_fire'
  | 'inference_failure';

export function LiveMonitoringPage({ onRefreshDashboard }: LiveMonitoringPageProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const captureCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | null>(null);
  const inFlightRef = useRef<boolean>(false);

  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('');
  const [cameraId, setCameraId] = useState<string>('webcam-01');
  const [cameraName, setCameraName] = useState<string>('Operator Webcam');
  const [latitude, setLatitude] = useState<string>('');
  const [longitude, setLongitude] = useState<string>('');
  const [samplingFps, setSamplingFps] = useState<number>(1.0);
  const [persistMode, setPersistMode] = useState<'detections_only' | 'all_frames'>(
    'detections_only',
  );

  const [monitoring, setMonitoring] = useState<boolean>(false);
  const [session, setSession] = useState<LiveSessionRead | null>(null);
  const [monitorState, setMonitorState] = useState<MonitorState>('disconnected');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [latestFrame, setLatestFrame] = useState<LiveFrameInferResponse | null>(null);
  const [capturedPreviewUrl, setCapturedPreviewUrl] = useState<string | null>(null);
  const [recentHistory, setRecentHistory] = useState<CameraDetectionRecord[]>([]);
  const [rtspStatus, setRtspStatus] = useState<RTSPStatusResponse | null>(null);
  const [framesSent, setFramesSent] = useState<number>(0);

  const loadInitialState = useCallback(async () => {
    try {
      const [history, rtsp] = await Promise.all([
        amberApi.getCvDetections({ limit: 20 }),
        amberApi.getRtspStatus().catch(() => null),
      ]);
      setRecentHistory(Array.isArray(history) ? history : []);
      if (rtsp) setRtspStatus(rtsp);
    } catch {
      // Non-fatal on initial load
    }
  }, []);

  useEffect(() => {
    void loadInitialState();
  }, [loadInitialState]);

  // Enumerate cameras when permitted (without activating the camera stream)
  useEffect(() => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    navigator.mediaDevices
      .enumerateDevices()
      .then((list) => {
        const cams = list.filter((d) => d.kind === 'videoinput');
        setDevices(cams);
        if (cams.length > 0 && !selectedDeviceId) {
          setSelectedDeviceId(cams[0].deviceId);
        }
      })
      .catch(() => {
        // Ignore device enumeration errors prior to permission
      });
  }, [selectedDeviceId]);

  // Subscribe to SSE live detection events for real-time updates without page refresh
  useEffect(() => {
    if (typeof EventSource === 'undefined') return;
    const apiBase = import.meta.env.VITE_API_BASE_URL ?? '/api/v1';
    const source = new EventSource(`${apiBase}/cv/live/events`);
    source.addEventListener('detection', (event) => {
      try {
        const parsed = JSON.parse((event as MessageEvent).data) as LiveFrameInferResponse;
        setLatestFrame(parsed);
        if (parsed.persisted) {
          void amberApi.getCvDetections({ limit: 20 }).then(setRecentHistory).catch(() => {});
        }
      } catch {
        // Ignore malformed SSE payload
      }
    });
    return () => source.close();
  }, []);

  const stopCameraResources = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    inFlightRef.current = false;
  }, []);

  useEffect(() => {
    return () => {
      stopCameraResources();
    };
  }, [stopCameraResources]);

  const captureAndInferFrame = useCallback(
    async (activeSessionId: string) => {
      if (inFlightRef.current) return;
      const video = videoRef.current;
      const canvas = captureCanvasRef.current;
      if (!video || !canvas || video.readyState < 2 || video.videoWidth === 0) {
        return;
      }

      inFlightRef.current = true;
      try {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

        const blob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve, 'image/jpeg', 0.85),
        );
        if (!blob) return;

        const frameUrl = canvas.toDataURL('image/jpeg', 0.8);
        setCapturedPreviewUrl(frameUrl);

        const formData = new FormData();
        formData.append('file', blob, 'webcam_frame.jpg');
        formData.append('session_id', activeSessionId);
        formData.append('camera_id', cameraId.trim() || 'webcam-01');
        formData.append('camera_name', cameraName.trim() || 'Operator Webcam');
        formData.append('camera_source_type', 'webcam');
        formData.append('captured_at', new Date().toISOString());
        formData.append('persist_mode', persistMode);
        if (latitude.trim()) formData.append('latitude', latitude.trim());
        if (longitude.trim()) formData.append('longitude', longitude.trim());

        const res = await amberApi.inferLiveFrame(formData);
        setLatestFrame(res);
        setFramesSent((n) => n + 1);
        setCameraError(null);

        if (res.predicted_class === 'fire') {
          setMonitorState('candidate_fire');
        } else if (res.predicted_class === 'smoke') {
          setMonitorState('candidate_smoke');
        } else {
          setMonitorState('no_detection');
        }

        if (res.persisted) {
          onRefreshDashboard();
          const updated = await amberApi.getCvDetections({ limit: 20 });
          setRecentHistory(updated);
        }
      } catch (err) {
        setMonitorState('inference_failure');
        setCameraError(err instanceof Error ? err.message : 'Frame inference failed');
      } finally {
        inFlightRef.current = false;
      }
    },
    [cameraId, cameraName, latitude, longitude, persistMode, onRefreshDashboard],
  );

  const handleStartMonitoring = async () => {
    setCameraError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Browser webcam API (navigator.mediaDevices.getUserMedia) is unavailable.');
      setMonitorState('disconnected');
      return;
    }

    try {
      const constraints: MediaStreamConstraints = {
        video: selectedDeviceId ? { deviceId: { exact: selectedDeviceId } } : true,
        audio: false,
      };
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        void videoRef.current.play().catch(() => {
          // autoPlay handles stream startup; ignore transient AbortError on srcObject swap
        });
      }

      // Refresh labeled device list after permission is granted
      const allDevices = await navigator.mediaDevices.enumerateDevices();
      setDevices(allDevices.filter((d) => d.kind === 'videoinput'));

      const latNum = latitude.trim() ? Number(latitude) : undefined;
      const lonNum = longitude.trim() ? Number(longitude) : undefined;
      const started = await amberApi.startLiveSession({
        camera_id: cameraId.trim() || 'webcam-01',
        camera_name: cameraName.trim() || 'Operator Webcam',
        camera_source_type: 'webcam',
        latitude: Number.isFinite(latNum) ? latNum : undefined,
        longitude: Number.isFinite(lonNum) ? lonNum : undefined,
        sampling_fps: samplingFps,
        persist_mode: persistMode,
      });

      setSession(started);
      setMonitoring(true);
      setMonitorState('no_detection');
      setFramesSent(0);

      const intervalMs = Math.max(500, Math.round(1000 / samplingFps));
      timerRef.current = window.setInterval(() => {
        void captureAndInferFrame(started.session_id);
      }, intervalMs);
    } catch (err) {
      stopCameraResources();
      setMonitoring(false);
      setMonitorState('disconnected');
      setCameraError(
        err instanceof Error ? err.message : 'Unable to access webcam or start live session.',
      );
    }
  };

  const handleStopMonitoring = async () => {
    stopCameraResources();
    setMonitoring(false);
    setMonitorState('disconnected');
    if (session) {
      try {
        const stopped = await amberApi.stopLiveSession(session.session_id);
        setSession(stopped);
      } catch {
        // Ignore stop error if backend restarted
      }
    }
  };

  const statusBadge = (() => {
    switch (monitorState) {
      case 'candidate_fire':
        return { label: 'Candidate Fire Detection', cls: 'border-[#EF6262]/60 bg-[#331216] text-[#FBCACA]' };
      case 'candidate_smoke':
        return { label: 'Candidate Smoke Detection', cls: 'border-[#E7A93B]/60 bg-[#2C200B] text-[#F7D794]' };
      case 'inference_failure':
        return { label: 'Inference Failure', cls: 'border-[#EF6262]/60 bg-[#331216] text-[#FBCACA]' };
      case 'no_detection':
        return { label: 'No Detection (Monitoring)', cls: 'border-[#2DD4BF]/50 bg-[#0D2E2A] text-[#99F6E4]' };
      default:
        return { label: 'Camera Disconnected', cls: 'border-[#334457] bg-[#17212D] text-[#8998A9]' };
    }
  })();

  return (
    <div data-testid="live-monitoring-page" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#E7A93B]/35 bg-[#2C200B]/70 px-4 py-2.5 text-xs text-[#F7D794]">
        <div className="flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0 text-[#E7A93B]" />
          <span>
            AI-generated detections are candidate observations and require human verification.
            They do not independently establish the presence of a fire.
          </span>
        </div>
        <span className={`rounded border px-2.5 py-0.5 font-mono text-[11px] ${statusBadge.cls}`}>
          {statusBadge.label}
        </span>
      </div>

      {cameraError && (
        <div
          role="alert"
          className="rounded border border-[#EF6262]/40 bg-[#331216] px-4 py-2.5 text-xs text-[#FBCACA]"
        >
          {cameraError}
        </div>
      )}

      {/* Camera Configuration & Controls */}
      <div className="rounded border border-[#253241] bg-[#141C26] p-4 text-xs">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#253241] pb-2.5">
          <div className="flex items-center gap-2 font-display text-sm font-semibold text-[#EDF2F7]">
            <Video className="h-4 w-4 text-[#E7A93B]" />
            <span>Live Webcam & Continuous Inference Controls</span>
          </div>
          <div className="flex items-center gap-2">
            {!monitoring ? (
              <button
                type="button"
                onClick={() => void handleStartMonitoring()}
                className="inline-flex items-center gap-1.5 rounded bg-[#E7A93B] px-3 py-1.5 font-semibold text-[#090D13] hover:bg-[#F7D794]"
              >
                <Play className="h-3.5 w-3.5" />
                <span>Start Monitoring</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handleStopMonitoring()}
                className="inline-flex items-center gap-1.5 rounded border border-[#EF6262]/60 bg-[#331216] px-3 py-1.5 font-semibold text-[#FBCACA] hover:bg-[#49191F]"
              >
                <Square className="h-3.5 w-3.5" />
                <span>Stop Monitoring</span>
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="flex flex-col gap-1">
            <span className="font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
              Camera Device
            </span>
            <select
              value={selectedDeviceId}
              disabled={monitoring}
              onChange={(e) => setSelectedDeviceId(e.target.value)}
              className="rounded border border-[#253241] bg-[#090D13] px-2.5 py-1.5 text-[#EDF2F7]"
            >
              {devices.length === 0 ? (
                <option value="">Default Browser Camera</option>
              ) : (
                devices.map((dev, i) => (
                  <option key={dev.deviceId || i} value={dev.deviceId}>
                    {dev.label || `Camera ${i + 1}`}
                  </option>
                ))
              )}
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
              Camera ID
            </span>
            <input
              value={cameraId}
              disabled={monitoring}
              onChange={(e) => setCameraId(e.target.value)}
              className="rounded border border-[#253241] bg-[#090D13] px-2.5 py-1.5 text-[#EDF2F7]"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
              Camera Name
            </span>
            <input
              value={cameraName}
              disabled={monitoring}
              onChange={(e) => setCameraName(e.target.value)}
              className="rounded border border-[#253241] bg-[#090D13] px-2.5 py-1.5 text-[#EDF2F7]"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
              Sampling Rate (FPS)
            </span>
            <select
              value={samplingFps}
              disabled={monitoring}
              onChange={(e) => setSamplingFps(Number(e.target.value))}
              className="rounded border border-[#253241] bg-[#090D13] px-2.5 py-1.5 font-mono text-[#EDF2F7]"
            >
              <option value={0.5}>0.5 FPS (every 2s)</option>
              <option value={1}>1.0 FPS (every 1s)</option>
              <option value={2}>2.0 FPS (every 0.5s)</option>
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
              Latitude (Optional, Manual)
            </span>
            <input
              type="number"
              step="any"
              placeholder="e.g. 22.7196"
              value={latitude}
              disabled={monitoring}
              onChange={(e) => setLatitude(e.target.value)}
              className="rounded border border-[#253241] bg-[#090D13] px-2.5 py-1.5 font-mono text-[#EDF2F7]"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
              Longitude (Optional, Manual)
            </span>
            <input
              type="number"
              step="any"
              placeholder="e.g. 75.8577"
              value={longitude}
              disabled={monitoring}
              onChange={(e) => setLongitude(e.target.value)}
              className="rounded border border-[#253241] bg-[#090D13] px-2.5 py-1.5 font-mono text-[#EDF2F7]"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
              DB Persistence Policy
            </span>
            <select
              value={persistMode}
              disabled={monitoring}
              onChange={(e) =>
                setPersistMode(e.target.value as 'detections_only' | 'all_frames')
              }
              className="rounded border border-[#253241] bg-[#090D13] px-2.5 py-1.5 text-[#EDF2F7]"
            >
              <option value="detections_only">Persist fire/smoke detections only</option>
              <option value="all_frames">Persist all sampled frames</option>
            </select>
          </label>

          <div className="flex flex-col justify-end">
            <div className="rounded border border-[#253241] bg-[#090D13] px-2.5 py-1.5 font-mono text-[10px] text-[#8998A9]">
              RTSP Adapter: {rtspStatus?.opencv_available ? 'Ready' : 'OpenCV not installed'}
            </div>
          </div>
        </div>
      </div>

      {/* Preview + Captured Frame Overlay + Telemetry */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="rounded border border-[#253241] bg-[#141C26] p-4">
          <div className="mb-2 flex items-center justify-between font-mono text-[11px] uppercase tracking-wider text-[#8998A9]">
            <span className="flex items-center gap-1.5">
              <Camera className="h-3.5 w-3.5 text-[#E7A93B]" />
              Live Camera Preview
            </span>
            <span>{monitoring ? 'ACTIVE' : 'IDLE'}</span>
          </div>
          <div className="relative aspect-video overflow-hidden rounded border border-[#253241] bg-[#090D13]">
            <video
              ref={videoRef}
              autoPlay
              muted
              playsInline
              className={`h-full w-full object-contain ${monitoring ? 'block' : 'hidden'}`}
            />
            {!monitoring && (
              <div className="flex h-full flex-col items-center justify-center gap-2 text-xs text-[#8998A9]">
                <CameraOff className="h-6 w-6" />
                <span>Click &quot;Start Monitoring&quot; to activate webcam</span>
              </div>
            )}
          </div>
          <canvas ref={captureCanvasRef} className="hidden" />
        </div>

        <div className="rounded border border-[#253241] bg-[#141C26] p-4">
          <div className="mb-2 flex items-center justify-between font-mono text-[11px] uppercase tracking-wider text-[#8998A9]">
            <span className="flex items-center gap-1.5">
              <Radio className="h-3.5 w-3.5 text-[#E7A93B]" />
              Latest Captured Frame & Overlay
            </span>
            <span>{framesSent} frames</span>
          </div>
          <div className="relative aspect-video overflow-hidden rounded border border-[#253241] bg-[#090D13]">
            {capturedPreviewUrl ? (
              <>
                <img
                  src={capturedPreviewUrl}
                  alt="Latest sampled webcam frame"
                  className="h-full w-full object-contain"
                />
                {latestFrame && latestFrame.detections.length > 0 && (
                  <svg
                    viewBox="0 0 1 1"
                    preserveAspectRatio="none"
                    className="pointer-events-none absolute inset-0 h-full w-full"
                  >
                    {latestFrame.detections.map((box, idx) => {
                      const [x1, y1, x2, y2] = box.bbox_norm;
                      const stroke = box.label === 'fire' ? '#EF6262' : '#E7A93B';
                      return (
                        <g key={idx}>
                          <rect
                            x={x1}
                            y={y1}
                            width={Math.max(0.01, x2 - x1)}
                            height={Math.max(0.01, y2 - y1)}
                            fill="none"
                            stroke={stroke}
                            strokeWidth="0.008"
                          />
                        </g>
                      );
                    })}
                  </svg>
                )}
              </>
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-[#8998A9]">
                No sampled frame yet
              </div>
            )}
          </div>
        </div>

        {/* Live Telemetry */}
        <div className="rounded border border-[#253241] bg-[#141C26] p-4 text-xs">
          <div className="mb-3 border-b border-[#253241] pb-2 font-mono text-[11px] uppercase tracking-wider text-[#EDF2F7]">
            Live Inference Telemetry
          </div>
          <dl className="grid grid-cols-2 gap-3 text-[11px]">
            <div>
              <dt className="font-mono text-[10px] uppercase text-[#8998A9]">Predicted Class</dt>
              <dd className="mt-0.5 font-mono font-semibold text-[#EDF2F7]">
                {latestFrame?.predicted_class ?? '—'}
              </dd>
            </div>
            <div>
              <dt className="font-mono text-[10px] uppercase text-[#8998A9]">
                Raw Confidence (Uncalibrated)
              </dt>
              <dd className="mt-0.5 font-mono text-[#E7A93B]">
                {latestFrame ? latestFrame.raw_confidence.toFixed(4) : '—'}
              </dd>
            </div>
            <div>
              <dt className="font-mono text-[10px] uppercase text-[#8998A9]">Inference Latency</dt>
              <dd className="mt-0.5 font-mono text-[#EDF2F7]">
                {latestFrame ? `${latestFrame.inference_duration_ms.toFixed(1)} ms` : '—'}
              </dd>
            </div>
            <div>
              <dt className="font-mono text-[10px] uppercase text-[#8998A9]">Model Version</dt>
              <dd className="mt-0.5 font-mono text-[#EDF2F7]">
                {latestFrame ? `${latestFrame.model_name} (${latestFrame.model_version})` : '—'}
              </dd>
            </div>
            <div className="col-span-2">
              <dt className="font-mono text-[10px] uppercase text-[#8998A9]">
                Detection Timestamp (UTC)
              </dt>
              <dd className="mt-0.5 font-mono text-[#8998A9]">
                {latestFrame ? formatUtcTimestamp(latestFrame.processed_at) : '—'}
              </dd>
            </div>
            {session && (
              <div className="col-span-2 rounded border border-[#253241] bg-[#090D13] p-2 font-mono text-[10px] text-[#8998A9]">
                Session {session.session_id.slice(0, 8)} · Status: {session.status}
              </div>
            )}
          </dl>
        </div>
      </div>

      {/* Recent Persisted Camera Detections */}
      <div className="rounded border border-[#253241] bg-[#141C26] p-4 text-xs">
        <div className="mb-2.5 font-display text-sm font-semibold text-[#EDF2F7]">
          Recent Persisted Camera Detections ({recentHistory.length})
        </div>
        {recentHistory.length === 0 ? (
          <p className="text-[11px] text-[#8998A9]">No persisted camera detections yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[11px]">
              <thead className="border-b border-[#253241] font-mono text-[10px] uppercase text-[#8998A9]">
                <tr>
                  <th className="py-2 pr-3">Camera</th>
                  <th className="py-2 pr-3">Class</th>
                  <th className="py-2 pr-3">Raw Conf.</th>
                  <th className="py-2 pr-3">Latency</th>
                  <th className="py-2 pr-3">Coordinates</th>
                  <th className="py-2">Processed (UTC)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#253241] font-mono text-[#EDF2F7]">
                {recentHistory.slice(0, 10).map((item) => (
                  <tr key={item.id}>
                    <td className="py-2 pr-3">{item.camera_id ?? '—'}</td>
                    <td className="py-2 pr-3">{item.predicted_class}</td>
                    <td className="py-2 pr-3">{item.raw_confidence.toFixed(4)}</td>
                    <td className="py-2 pr-3">{item.inference_duration_ms.toFixed(1)} ms</td>
                    <td className="py-2 pr-3">
                      {item.latitude !== null && item.longitude !== null
                        ? `${item.latitude.toFixed(4)}, ${item.longitude.toFixed(4)}`
                        : 'Not provided'}
                    </td>
                    <td className="py-2 text-[#8998A9]">{formatUtcTimestamp(item.processed_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
