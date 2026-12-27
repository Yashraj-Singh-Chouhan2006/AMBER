import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SatelliteIntelligencePage } from '../pages/SatelliteIntelligencePage';
import { amberApi } from '../services/api';

vi.mock('../components/IncidentMap', () => ({
  IncidentMap: () => <div data-testid="mock-incident-map" />,
}));

const mockStats = {
  total_observations: 100,
  india_observations: 75,
  outside_india_observations: 25,
  linked_detection_events: 75,
  avg_frp_mw: 12.45,
  max_frp_mw: 84.2,
  confidence_breakdown: { high: 10, nominal: 70, low: 20 },
  recent_ingestion_runs: [
    {
      id: 'run-1',
      source_file: 'J2_VIIRS_C2_South_Asia_VJ214IMGTDL_NRT_2026311.txt',
      started_at: '2026-11-07T06:20:00Z',
      completed_at: '2026-11-07T06:20:05Z',
      status: 'completed',
      total_rows: 100,
      valid_rows: 100,
      india_rows: 75,
      outside_india_rows: 25,
      duplicate_rows: 0,
      updated_rows: 0,
      malformed_rows: 0,
      created_detections: 75,
      error_summary: [],
    },
  ],
};

const mockObservations = [
  {
    id: 'obs-1',
    observation_hash: 'hash-1',
    ingestion_run_id: 'run-1',
    detection_event_id: 'det-1',
    satellite: 'N21',
    latitude: 22.7196,
    longitude: 75.8577,
    bright_ti4: 341.78,
    bright_ti5: 296.73,
    frp: 25.5,
    raw_confidence: 'high',
    acquired_at: '2026-11-07T06:18:00Z',
    daynight: 'D',
    scan: 0.4,
    track: 0.38,
    version: '2.0NRT',
    within_india: true,
    source_file: 'J2_VIIRS_C2_South_Asia_VJ214IMGTDL_NRT_2026311.txt',
    processing_status: 'linked',
    ingested_at: '2026-11-07T06:20:00Z',
  },
];

describe('SatelliteIntelligencePage', () => {
  it('renders satellite stats, analytics, ingestion history, and triggers ingestion', async () => {
    const getFilesSpy = vi
      .spyOn(amberApi, 'getSatelliteFiles')
      .mockResolvedValue(['J2_VIIRS_C2_South_Asia_VJ214IMGTDL_NRT_2026311.txt']);
    const ingestSpy = vi
      .spyOn(amberApi, 'ingestSatelliteFile')
      .mockResolvedValue(mockStats.recent_ingestion_runs[0]);
    const onRefreshDashboard = vi.fn().mockResolvedValue(undefined);
    const onSelectObservation = vi.fn().mockResolvedValue(undefined);

    render(
      <SatelliteIntelligencePage
        satelliteStats={mockStats}
        satelliteObservations={mockObservations}
        selectedObservation={null}
        detailLoading={false}
        detailError={null}
        partialErrors={{}}
        loading={false}
        onSelectObservation={onSelectObservation}
        onRefreshDashboard={onRefreshDashboard}
      />,
    );

    expect(screen.getByText('75%')).toBeInTheDocument();
    expect(screen.getByText('12.45 MW')).toBeInTheDocument();
    expect(screen.getByText('FIRMS Confidence Distribution')).toBeInTheDocument();
    expect(screen.getByText('FRP Analytics')).toBeInTheDocument();
    expect(screen.getByText('Observation Trends (UTC)')).toBeInTheDocument();
    expect(screen.getByText('Ingestion History')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByLabelText('Allowlisted FIRMS file')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Run Ingestion/i }));

    await waitFor(() => {
      expect(ingestSpy).toHaveBeenCalledWith({
        filename: 'J2_VIIRS_C2_South_Asia_VJ214IMGTDL_NRT_2026311.txt',
        create_detection_events: true,
        detection_india_only: true,
      });
    });

    expect(onRefreshDashboard).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/Ingestion Run Completed:/i)).toBeInTheDocument();

    getFilesSpy.mockRestore();
    ingestSpy.mockRestore();
  });

  it('displays error banner when allowlisted file listing fails', async () => {
    const getFilesSpy = vi
      .spyOn(amberApi, 'getSatelliteFiles')
      .mockRejectedValue(new Error('RAW_DATA_DIR unreadable'));

    render(
      <SatelliteIntelligencePage
        satelliteStats={mockStats}
        satelliteObservations={[]}
        selectedObservation={null}
        detailLoading={false}
        detailError={null}
        partialErrors={{}}
        loading={false}
        onSelectObservation={vi.fn().mockResolvedValue(undefined)}
        onRefreshDashboard={vi.fn().mockResolvedValue(undefined)}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText(/RAW_DATA_DIR unreadable/)).toBeInTheDocument();
    });

    getFilesSpy.mockRestore();
  });
});
