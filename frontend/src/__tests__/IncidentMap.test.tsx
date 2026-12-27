import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { IncidentMap } from '../components/IncidentMap';

vi.mock('leaflet', () => {
  const mockLayer = {
    addTo: vi.fn().mockReturnThis(),
    bringToBack: vi.fn().mockReturnThis(),
    clearLayers: vi.fn(),
    bindTooltip: vi.fn().mockReturnThis(),
    bindPopup: vi.fn().mockReturnThis(),
    on: vi.fn().mockReturnThis(),
  };
  const mockMap = {
    on: vi.fn(),
    remove: vi.fn(),
    removeLayer: vi.fn(),
    fitBounds: vi.fn(),
    getZoom: vi.fn(() => 5),
    project: vi.fn(() => ({ x: 100, y: 100 })),
    setView: vi.fn(),
  };
  return {
    default: {
      map: vi.fn(() => mockMap),
      tileLayer: vi.fn(() => mockLayer),
      layerGroup: vi.fn(() => mockLayer),
      circleMarker: vi.fn(() => mockLayer),
      marker: vi.fn(() => mockLayer),
      polyline: vi.fn(() => mockLayer),
      divIcon: vi.fn(() => ({})),
    },
  };
});

describe('IncidentMap controls', () => {
  it('renders key-free basemap options, layer toggles, clustering toggle, and India reset', () => {
    render(<IncidentMap incidents={[]} detections={[]} satelliteObservations={[]} />);

    const basemapSelect = screen.getByLabelText('Basemap provider') as HTMLSelectElement;
    expect(basemapSelect.value).toBe('esri_dark');
    expect(screen.getByRole('option', { name: 'Esri Dark Gray' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'OSM Dark' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'OpenStreetMap' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'CARTO Dark' })).not.toBeInTheDocument();

    fireEvent.change(basemapSelect, { target: { value: 'osm_dark' } });
    expect(basemapSelect.value).toBe('osm_dark');

    const clusterBtn = screen.getByRole('button', { name: /Cluster: ON/i });
    fireEvent.click(clusterBtn);
    expect(screen.getByRole('button', { name: /Cluster: OFF/i })).toBeInTheDocument();

    expect(screen.getByRole('button', { name: /VIIRS \(0\)/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Incidents \(0\)/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /CV \(0\)/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /IoT \(0\)/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /India/i })).toBeInTheDocument();
  });

  it('renders candidate CV detections and provisional correlation links', () => {
    render(
      <IncidentMap
        incidents={[]}
        cameraDetections={[
          {
            id: 'cam-1',
            detection_event_id: null,
            source_type: 'cv_camera',
            camera_id: 'cam-tower-01',
            latitude: 21.1161,
            longitude: 72.6331,
            captured_at: null,
            processed_at: '2026-12-26T17:00:00Z',
            model_name: 'yolo11s-fire-v1',
            model_version: '1.0.0',
            runtime_backend: 'onnxruntime_cpu',
            predicted_class: 'fire',
            raw_confidence: 0.82,
            detections_json: [],
            image_width: 640,
            image_height: 640,
            image_reference: 'tower.jpg',
            inference_duration_ms: 120,
            source_metadata: {},
            processing_status: 'received',
            is_simulated: false,
          },
        ]}
        correlationLines={[
          {
            satLat: 21.1161,
            satLon: 72.6331,
            camLat: 21.13,
            camLon: 72.64,
            distanceKm: 1.72,
          },
        ]}
      />,
    );

    expect(screen.getByRole('button', { name: /CV \(1\)/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Correlation \(1\)/i })).toBeInTheDocument();
    expect(screen.getByText(/Candidate CV/)).toBeInTheDocument();
    expect(screen.getByText(/Correlation Link/)).toBeInTheDocument();
  });
});
