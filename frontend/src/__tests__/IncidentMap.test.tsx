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
});
