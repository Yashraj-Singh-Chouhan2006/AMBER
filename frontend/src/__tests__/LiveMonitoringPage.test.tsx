import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { LiveMonitoringPage } from '../pages/LiveMonitoringPage';
import { amberApi } from '../services/api';

describe('LiveMonitoringPage', () => {
  it('renders candidate disclaimer, idle state, and handles camera permission denial cleanly', async () => {
    vi.spyOn(amberApi, 'getCvDetections').mockResolvedValue([]);
    vi.spyOn(amberApi, 'getRtspStatus').mockResolvedValue({
      opencv_available: false,
      active_streams: [],
      note: 'OpenCV not installed',
    });

    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        enumerateDevices: vi.fn().mockResolvedValue([]),
        getUserMedia: vi.fn().mockRejectedValue(new Error('Permission denied by user')),
      },
    });

    render(<LiveMonitoringPage onRefreshDashboard={vi.fn()} />);

    await waitFor(() => {
      expect(
        screen.getByText(/AI-generated detections are candidate observations/i),
      ).toBeInTheDocument();
    });
    expect(screen.getByText('Camera Disconnected')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Start Monitoring/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Permission denied by user');
    });
  });

  it('starts and stops live monitoring session cleanly when camera stream is available', async () => {
    const stopTrack = vi.fn();
    const fakeStream = { getTracks: () => [{ stop: stopTrack }] } as unknown as MediaStream;

    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        enumerateDevices: vi.fn().mockResolvedValue([
          { kind: 'videoinput', deviceId: 'cam-1', label: 'USB Webcam' } as MediaDeviceInfo,
        ]),
        getUserMedia: vi.fn().mockResolvedValue(fakeStream),
      },
    });

    HTMLMediaElement.prototype.play = vi.fn().mockResolvedValue(undefined);

    vi.spyOn(amberApi, 'getCvDetections').mockResolvedValue([]);
    vi.spyOn(amberApi, 'getRtspStatus').mockResolvedValue({
      opencv_available: false,
      active_streams: [],
      note: 'OpenCV not installed',
    });
    const startSpy = vi.spyOn(amberApi, 'startLiveSession').mockResolvedValue({
      session_id: 'sess-1',
      camera_id: 'webcam-01',
      camera_name: 'Operator Webcam',
      camera_source_type: 'webcam',
      latitude: null,
      longitude: null,
      sampling_fps: 1,
      persist_mode: 'detections_only',
      status: 'active',
      started_at: '2026-12-29T07:00:00Z',
      stopped_at: null,
      frames_processed: 0,
      detections_persisted: 0,
      errors_count: 0,
      avg_latency_ms: 0,
      last_frame_at: null,
      last_predicted_class: 'none',
      last_error: null,
    });
    const stopSpy = vi.spyOn(amberApi, 'stopLiveSession').mockResolvedValue({
      session_id: 'sess-1',
      camera_id: 'webcam-01',
      camera_name: 'Operator Webcam',
      camera_source_type: 'webcam',
      latitude: null,
      longitude: null,
      sampling_fps: 1,
      persist_mode: 'detections_only',
      status: 'stopped',
      started_at: '2026-12-29T07:00:00Z',
      stopped_at: '2026-12-29T07:00:10Z',
      frames_processed: 0,
      detections_persisted: 0,
      errors_count: 0,
      avg_latency_ms: 0,
      last_frame_at: null,
      last_predicted_class: 'none',
      last_error: null,
    });

    render(<LiveMonitoringPage onRefreshDashboard={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: /Start Monitoring/i }));

    await waitFor(() => {
      expect(startSpy).toHaveBeenCalled();
      expect(screen.getByRole('button', { name: /Stop Monitoring/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Stop Monitoring/i }));

    await waitFor(() => {
      expect(stopSpy).toHaveBeenCalledWith('sess-1');
      expect(stopTrack).toHaveBeenCalled();
    });
  });
});
