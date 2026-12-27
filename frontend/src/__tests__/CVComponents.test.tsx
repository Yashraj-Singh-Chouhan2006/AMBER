import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CVDetectionPage } from '../pages/CVDetectionPage';
import { amberApi } from '../services/api';

vi.mock('../services/api', () => ({
  amberApi: {
    getCvHealth: vi.fn(),
    getCvModels: vi.fn(),
    getCvDetections: vi.fn(),
    getCvDetectionById: vi.fn(),
    detectCv: vi.fn(),
    getDetections: vi.fn(),
  },
}));

describe('CVDetectionPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('URL', {
      createObjectURL: vi.fn(() => 'blob:mock-preview'),
      revokeObjectURL: vi.fn(),
    });
  });

  it('shows empty detection state and validates unsupported image upload', async () => {
    vi.mocked(amberApi.getCvHealth).mockResolvedValue({
      status: 'ready',
      onnxruntime_available: true,
      configured_models_count: 1,
      loaded_models_count: 1,
      inference_timeout_sec: 10,
      max_upload_bytes: 10485760,
      note: 'Ready',
    });
    vi.mocked(amberApi.getCvModels).mockResolvedValue([
      {
        model_name: 'yolo11s-fire-v1',
        model_version: '1.0.0',
        architecture: 'yolo11s-onnx',
        input_size: 640,
        class_names: { '0': 'smoke', '1': 'fire' },
        calibrated_thresholds: { smoke: 0.3, fire: 0.3 },
        checkpoint_present: true,
        sha256: 'abc',
        notes: null,
      },
    ]);
    vi.mocked(amberApi.getCvDetections).mockResolvedValue([]);

    render(<CVDetectionPage onRefreshDashboard={vi.fn()} />);

    await waitFor(() => {
      expect(screen.getByText(/Ready · 1 model loaded/i)).toBeInTheDocument();
    });
    expect(
      screen.getByText(/No persisted camera detections match the current filters/i)
    ).toBeInTheDocument();

    const input = screen.getByLabelText(/Camera image upload/i);
    const badFile = new File(['hello'], 'notes.txt', { type: 'text/plain' });
    fireEvent.change(input, { target: { files: [badFile] } });

    expect(screen.getByRole('alert')).toHaveTextContent(/Unsupported file type/i);
  });

  it('renders bounding boxes and uncalibrated confidence disclaimer on POST /api/v1/cv/detect', async () => {
    vi.mocked(amberApi.getCvHealth).mockResolvedValue({
      status: 'ready',
      onnxruntime_available: true,
      configured_models_count: 1,
      loaded_models_count: 1,
      inference_timeout_sec: 10,
      max_upload_bytes: 10485760,
      note: 'Ready',
    });
    vi.mocked(amberApi.getCvModels).mockResolvedValue([]);
    vi.mocked(amberApi.getCvDetections).mockResolvedValue([]);
    vi.mocked(amberApi.detectCv).mockResolvedValue({
      detection_id: 'det-123',
      source_type: 'cv_camera',
      model_name: 'yolo11s-fire-v1',
      model_version: '1.0.0',
      runtime_backend: 'onnxruntime_cpu',
      predicted_class: 'fire',
      raw_confidence: 0.84,
      detections: [
        {
          label: 'fire',
          confidence: 0.84,
          bbox_xyxy: [10, 20, 110, 120],
          bbox_norm: [0.05, 0.1, 0.55, 0.6],
        },
      ],
      image_width: 200,
      image_height: 200,
      inference_duration_ms: 165.4,
      processed_at: '2026-12-26T16:50:00Z',
      captured_at: null,
      camera_id: 'cam-tower-01',
      latitude: 21.1161,
      longitude: 72.6331,
      processing_status: 'received',
      confidence_note: 'Uncalibrated raw detector confidence score; not a calibrated fire probability.',
      persisted_detection_event_id: null,
    });

    render(<CVDetectionPage onRefreshDashboard={vi.fn()} />);

    const input = screen.getByLabelText(/Camera image upload/i);
    const validFile = new File([new Uint8Array([137, 80, 78, 71])], 'tower.png', {
      type: 'image/png',
    });
    fireEvent.change(input, { target: { files: [validFile] } });

    fireEvent.click(screen.getByRole('button', { name: /Run CV Detection/i }));

    await waitFor(() => {
      expect(screen.getByTestId('cv-bbox-overlay')).toBeInTheDocument();
    });
    expect(screen.getByText(/fire 84%/i)).toBeInTheDocument();
    expect(
      screen.getByText(/Uncalibrated raw detector confidence score; not a calibrated fire probability/i)
    ).toBeInTheDocument();
  });

  it('displays backend unavailable error state when CV health check fails', async () => {
    vi.mocked(amberApi.getCvHealth).mockRejectedValue(new Error('Failed to fetch'));
    vi.mocked(amberApi.getCvModels).mockRejectedValue(new Error('Failed to fetch'));
    vi.mocked(amberApi.getCvDetections).mockRejectedValue(new Error('Failed to fetch'));

    render(<CVDetectionPage onRefreshDashboard={vi.fn()} />);

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/CV Backend Unavailable: Failed to fetch/i);
    });
  });

  it('embeds cv_camera event provenance in the Event Provenance tab', async () => {
    vi.mocked(amberApi.getCvHealth).mockResolvedValue({
      status: 'ready',
      onnxruntime_available: true,
      configured_models_count: 1,
      loaded_models_count: 1,
      inference_timeout_sec: 10,
      max_upload_bytes: 10485760,
      note: 'Ready',
    });
    vi.mocked(amberApi.getCvModels).mockResolvedValue([]);
    vi.mocked(amberApi.getCvDetections).mockResolvedValue([]);
    vi.mocked(amberApi.getDetections).mockResolvedValue([
      {
        id: 'det-cv-1',
        source_type: 'cv_camera',
        latitude: 21.1161,
        longitude: 72.6331,
        detected_at: '2026-11-07T07:05:00Z',
        received_at: '2026-11-07T07:05:10Z',
        confidence: 0.82,
        evidence: { label: 'Smoke Plume', model_name: 'yolov8-fire-v1' },
        metadata: { camera_id: 'cam-hazira-01' },
        processing_status: 'received',
        is_simulated: true,
      },
    ]);

    render(<CVDetectionPage onRefreshDashboard={vi.fn()} />);

    fireEvent.click(
      screen.getByRole('button', { name: /Event Provenance & Camera Sources/i }),
    );

    await waitFor(() => {
      expect(screen.getByTestId('cv-event-provenance-panel')).toBeInTheDocument();
      expect(screen.getByText('Smoke Plume')).toBeInTheDocument();
    });
    expect(amberApi.getDetections).toHaveBeenCalledWith({
      source_type: 'cv_camera',
      limit: 200,
    });
    expect(screen.getByText('Simulated: 1')).toBeInTheDocument();
  });
});
