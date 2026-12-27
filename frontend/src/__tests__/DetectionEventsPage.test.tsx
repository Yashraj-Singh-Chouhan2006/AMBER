import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DetectionEventsPage } from '../pages/DetectionEventsPage';
import { amberApi } from '../services/api';

const sampleDetections = [
  {
    id: 'det-viirs-1',
    source_type: 'firms_viirs' as const,
    latitude: 22.7196,
    longitude: 75.8577,
    detected_at: '2026-11-07T06:18:00Z',
    received_at: '2026-11-07T06:20:00Z',
    confidence: 0.9,
    evidence: { frp: 45.76, bright_ti4: 341.78 },
    metadata: { satellite: 'N21', incident_id: 'inc-12345678' },
    processing_status: 'correlated',
    is_simulated: false,
  },
  {
    id: 'det-cv-1',
    source_type: 'cv_camera' as const,
    latitude: 21.1161,
    longitude: 72.6331,
    detected_at: '2026-11-07T07:05:00Z',
    received_at: '2026-11-07T07:05:10Z',
    confidence: 0.72,
    evidence: { smoke_score: 0.72 },
    metadata: { camera_id: 'cam-01' },
    processing_status: 'received',
    is_simulated: true,
  },
];

describe('DetectionEventsPage', () => {
  it('fetches detections from GET /detections, filters by source type, and inspects row details', async () => {
    const spy = vi.spyOn(amberApi, 'getDetections').mockResolvedValue(sampleDetections);

    render(<DetectionEventsPage />);

    await waitFor(() => {
      expect(screen.getByText('Detection Event Stream')).toBeInTheDocument();
    });

    expect(spy).toHaveBeenCalledWith({
      source_type: undefined,
      limit: 50,
      offset: 0,
    });
    expect(screen.getByText('22.7196, 75.8577')).toBeInTheDocument();
    expect(screen.getByText('inc-1234')).toBeInTheDocument();

    // Click row to open inspector
    fireEvent.click(screen.getByText('22.7196, 75.8577'));
    expect(screen.getByText('Detection Event Detail')).toBeInTheDocument();
    expect(screen.getByText('inc-12345678')).toBeInTheDocument();

    // Change source type filter -> re-queries API
    fireEvent.change(screen.getByLabelText('Source Type'), {
      target: { value: 'cv_camera' },
    });

    await waitFor(() => {
      expect(spy).toHaveBeenCalledWith({
        source_type: 'cv_camera',
        limit: 50,
        offset: 0,
      });
    });

    spy.mockRestore();
  });

  it('displays error banner with retry when GET /detections fails', async () => {
    const spy = vi
      .spyOn(amberApi, 'getDetections')
      .mockRejectedValueOnce(new Error('Database unavailable'))
      .mockResolvedValueOnce([]);

    render(<DetectionEventsPage />);

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Database unavailable');
    });

    fireEvent.click(screen.getByRole('button', { name: /Retry/i }));

    await waitFor(() => {
      expect(screen.getByText('No detection events found')).toBeInTheDocument();
    });

    spy.mockRestore();
  });
});
