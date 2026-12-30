import { vi } from 'vitest';
import { amberApi } from '../../services/api';

/**
 * Registers lightweight, deterministic mocks for every endpoint read by the
 * dashboard shell. Useful for tests that mount <App /> and cross the
 * landing/dashboard route boundary.
 */
export function mockDashboardApi() {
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
}
