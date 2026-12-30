import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { amberApi } from '../services/api';

vi.mock('../components/IncidentMap', () => ({
  IncidentMap: () => <div data-testid="mock-incident-map" />,
}));

describe('App Navigation (All 7 Pages)', () => {
  it('opens all 7 sidebar pages with active highlighting and matching headers', async () => {
    vi.spyOn(amberApi, 'getHealth').mockResolvedValue({
      status: 'ok',
      service: 'amber-backend',
      version: '0.1.0',
      database: 'connected',
      timestamp: '2026-11-07T06:00:00Z',
    });
    vi.spyOn(amberApi, 'getDashboardSummary').mockResolvedValue({
      total_incidents: 0,
      active_incidents: 0,
      total_detections: 1,
      total_alerts: 0,
      pending_alerts: 0,
      simulated_incidents: 0,
      severity_breakdown: { low: 0, medium: 0, high: 0, critical: 0 },
      source_breakdown: { firms_viirs: 1, cv_camera: 0, iot_sensor: 0, manual: 0 },
    });
    vi.spyOn(amberApi, 'getIncidents').mockResolvedValue([]);
    vi.spyOn(amberApi, 'getDetections').mockResolvedValue([
      {
        id: 'det-1',
        source_type: 'cv_camera',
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
    ]);
    vi.spyOn(amberApi, 'getAlerts').mockResolvedValue([]);
    vi.spyOn(amberApi, 'getSatelliteObservations').mockResolvedValue([]);
    vi.spyOn(amberApi, 'getSatelliteStats').mockResolvedValue({
      total_observations: 10,
      india_observations: 8,
      outside_india_observations: 2,
      linked_detection_events: 8,
      avg_frp_mw: 5.5,
      max_frp_mw: 20.1,
      confidence_breakdown: { high: 2, nominal: 6, low: 2 },
      recent_ingestion_runs: [],
    });
    vi.spyOn(amberApi, 'getSatelliteFiles').mockResolvedValue([]);
    vi.spyOn(amberApi, 'getCvDetections').mockResolvedValue([]);
    vi.spyOn(amberApi, 'getCvHealth').mockResolvedValue({
      status: 'ready',
      onnxruntime_available: true,
      configured_models_count: 1,
      loaded_models_count: 1,
      inference_timeout_sec: 10,
      max_upload_bytes: 10485760,
      note: 'Ready',
    });
    vi.spyOn(amberApi, 'getCvModels').mockResolvedValue([]);
    vi.spyOn(amberApi, 'getCorrelations').mockResolvedValue([]);

    window.history.replaceState(null, '', '/dashboard/overview');
    render(<App />);

    // 1. Overview (default)
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Overview' })).toBeInTheDocument();
      expect(screen.getByText('Active Incidents')).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: /Overview/i })).toHaveClass('border-[#C5794B]/45');

    // 2. Incident Monitoring
    fireEvent.click(screen.getByRole('button', { name: /Incident Monitoring/i }));
    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: 'Incident Monitoring & Geospatial Map' }),
      ).toBeInTheDocument();
      expect(screen.getByText('Operational & Satellite Filters')).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: /Incident Monitoring/i })).toHaveClass(
      'border-[#C5794B]/45',
    );

    // 3. Satellite Intelligence
    fireEvent.click(screen.getByRole('button', { name: /Satellite Intelligence/i }));
    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: 'Satellite Intelligence & FIRMS Ingestion' }),
      ).toBeInTheDocument();
      expect(screen.getByText('FIRMS Confidence Distribution')).toBeInTheDocument();
      expect(screen.getByText('FRP Analytics')).toBeInTheDocument();
    });
    expect(screen.queryByText('Detection Event Stream')).not.toBeInTheDocument();

    // 4. Detection Events
    fireEvent.click(screen.getByRole('button', { name: /Detection Events/i }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Detection Events' })).toBeInTheDocument();
      expect(screen.getByText('Detection Event Stream')).toBeInTheDocument();
    });
    expect(screen.queryByText('FIRMS Confidence Distribution')).not.toBeInTheDocument();

    // 5. Alerts & Response
    fireEvent.click(screen.getByRole('button', { name: /Alerts & Response/i }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Alerts & Response' })).toBeInTheDocument();
      expect(screen.getByTestId('alerts-response-page')).toBeInTheDocument();
      expect(screen.getByText('Matching Alerts')).toBeInTheDocument();
      expect(screen.getAllByText('Pending Approval').length).toBeGreaterThanOrEqual(1);
      expect(screen.getByLabelText('Alert Level')).toBeInTheDocument();
      expect(screen.getByText('No alerts found')).toBeInTheDocument();
      expect(screen.getByText('Alert Detail Inspector')).toBeInTheDocument();
    });

    // 6. CV Detection (real inference + embedded event provenance)
    fireEvent.click(screen.getByRole('button', { name: 'CV Detection' }));
    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: 'Computer Vision Detection' }),
      ).toBeInTheDocument();
      expect(screen.getByText('Persisted Camera Detections')).toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: /Event Provenance & Camera Sources/i }),
      ).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: 'CV Detection' })).toHaveClass('border-[#C5794B]/45');

    // 7. Evidence Correlation
    fireEvent.click(screen.getByRole('button', { name: 'Evidence Correlation' }));
    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: 'Satellite–Camera Evidence Correlation' }),
      ).toBeInTheDocument();
      expect(screen.getByText('Associated Evidence Pairs (0)')).toBeInTheDocument();
      expect(
        screen.getByText(/No satellite-camera correlations found/i),
      ).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: 'Evidence Correlation' })).toHaveClass(
      'border-[#C5794B]/45',
    );

    vi.restoreAllMocks();
  });
});
