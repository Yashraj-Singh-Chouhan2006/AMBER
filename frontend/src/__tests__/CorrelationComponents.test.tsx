import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CorrelationPage } from '../pages/CorrelationPage';
import { amberApi } from '../services/api';

vi.mock('../services/api', () => ({
  amberApi: {
    getCorrelations: vi.fn(),
    getCorrelationDetail: vi.fn(),
    runCorrelation: vi.fn(),
  },
}));

vi.mock('../components/IncidentMap', () => ({
  IncidentMap: () => <div data-testid="mock-correlation-map" />,
}));

describe('CorrelationPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders safety disclaimer, associated pairs, and chronological timeline on selection', async () => {
    const sampleCorr = {
      id: 'corr-1',
      satellite_observation_id: 'sat-1',
      camera_detection_id: 'cam-1',
      distance_km: 1.72,
      time_delta_minutes: 25.0,
      spatial_radius_km: 10.0,
      temporal_window_minutes: 180.0,
      association_score: 0.85,
      correlation_status: 'candidate_association',
      created_at: '2026-12-26T17:20:00Z',
      safety_note:
        'Provisional spatial-temporal evidence association only; does not confirm a wildfire or trigger alerts.',
      evidence_summary: {
        satellite: {
          id: 'sat-1',
          satellite: 'NOAA-21',
          latitude: 21.1161,
          longitude: 72.6331,
          frp: 18.5,
          raw_confidence: 'high',
          acquired_at: '2026-12-20T10:00:00Z',
          within_india: true,
          source_file: 'firms.csv',
        },
        camera: {
          id: 'cam-1',
          camera_id: 'cam-match-01',
          latitude: 21.13,
          longitude: 72.64,
          predicted_class: 'fire',
          raw_confidence: 0.82,
          timestamp_used: '2026-12-20T10:25:00Z',
          timestamp_source: 'captured_at',
          model_name: 'yolo11s-fire-v1',
          model_version: '1.0.0',
          is_simulated: true,
        },
      },
    };

    vi.mocked(amberApi.getCorrelations).mockResolvedValue([sampleCorr]);
    vi.mocked(amberApi.getCorrelationDetail).mockResolvedValue({
      ...sampleCorr,
      timeline: [
        {
          timestamp: '2026-12-20T10:00:00Z',
          timestamp_source: 'acquired_at',
          source_type: 'firms_viirs',
          source_id: 'sat-1',
          summary: 'NOAA-21 VIIRS thermal anomaly (FRP 18.50 MW, conf: high)',
          latitude: 21.1161,
          longitude: 72.6331,
        },
        {
          timestamp: '2026-12-20T10:25:00Z',
          timestamp_source: 'captured_at',
          source_type: 'cv_camera',
          source_id: 'cam-1',
          summary: 'Camera cam-match-01 candidate fire (raw score 0.82)',
          latitude: 21.13,
          longitude: 72.64,
        },
      ],
    });

    render(<CorrelationPage />);

    await waitFor(() => {
      expect(screen.getByText(/cam-match-01/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/do not confirm wildfires/i)).toBeInTheDocument();
    expect(screen.getByText(/1.72 km/i)).toBeInTheDocument();

    fireEvent.click(screen.getByText(/cam-match-01/i));

    await waitFor(() => {
      expect(screen.getByText(/NOAA-21 VIIRS thermal anomaly/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/Camera cam-match-01 candidate fire/i)).toBeInTheDocument();
  });
});
