import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ComputerVisionPage } from '../pages/ComputerVisionPage';
import { amberApi } from '../services/api';

const sampleCvDetections = [
  {
    id: 'det-cv-1',
    source_type: 'cv_camera' as const,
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
];

describe('ComputerVisionPage', () => {
  it('fetches cv_camera detections, distinguishes unavailable live stream vs simulated source, and inspects detection details', async () => {
    const spy = vi.spyOn(amberApi, 'getDetections').mockResolvedValue(sampleCvDetections);

    render(<ComputerVisionPage />);

    await waitFor(() => {
      expect(screen.getByTestId('computer-vision-page')).toBeInTheDocument();
    });

    expect(spy).toHaveBeenCalledWith({ source_type: 'cv_camera', limit: 200 });
    expect(
      screen.getByText(/Live Camera Stream & Bounding-Box Inference Unavailable/i),
    ).toBeInTheDocument();
    expect(screen.getByText('Simulated: 1')).toBeInTheDocument();
    expect(screen.getByText('Smoke Plume')).toBeInTheDocument();

    // Inspect row
    fireEvent.click(screen.getByText('Smoke Plume'));
    expect(screen.getByText(/"yolov8-fire-v1"/)).toBeInTheDocument();

    spy.mockRestore();
  });

  it('displays error banner and retry recovers to empty state', async () => {
    const spy = vi
      .spyOn(amberApi, 'getDetections')
      .mockRejectedValueOnce(new Error('CV telemetry unavailable'))
      .mockResolvedValueOnce([]);

    render(<ComputerVisionPage />);

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('CV telemetry unavailable');
    });

    fireEvent.click(screen.getByRole('button', { name: /Retry/i }));

    await waitFor(() => {
      expect(screen.getByText('No CV camera detections recorded')).toBeInTheDocument();
    });

    spy.mockRestore();
  });
});
