import { useEffect, useRef } from 'react';
import L from 'leaflet';
import type {
  CameraDetectionRecord,
  DetectionEvent,
  Incident,
  SatelliteObservation,
} from '../types/amber';
import { formatLabel, formatUtcTimestamp, severityColorHex } from '../utils/formatting';

export interface CorrelationLinkLine {
  satLat: number;
  satLon: number;
  camLat: number;
  camLon: number;
  distanceKm: number;
}

interface IncidentMapProps {
  incidents: Incident[];
  detections?: DetectionEvent[];
  cameraDetections?: CameraDetectionRecord[];
  satelliteObservations?: SatelliteObservation[];
  correlationLines?: CorrelationLinkLine[];
  onSelectObservation?: (id: string) => void;
  heightClass?: string;
}

const INDIA_CENTER: [number, number] = [22.5, 79.0];

function satelliteMarkerColor(obs: SatelliteObservation): string {
  if (!obs.within_india) return '#64748b';
  if (obs.raw_confidence === 'high') return '#f59e0b';
  if (obs.raw_confidence === 'nominal') return '#fbbf24';
  return '#38bdf8';
}

export function IncidentMap({
  incidents,
  detections = [],
  cameraDetections = [],
  satelliteObservations = [],
  correlationLines = [],
  onSelectObservation,
  heightClass = 'h-[420px]',
}: IncidentMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: INDIA_CENTER,
      zoom: 5,
      zoomControl: true,
    });

    L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
      {
        attribution: 'Tiles &copy; Esri &mdash; Esri, DeLorme, NAVTEQ',
        maxZoom: 16,
      },
    ).addTo(map);

    L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}',
      {
        maxZoom: 16,
      },
    ).addTo(map);

    const layerGroup = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = layerGroup;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const group = layerGroupRef.current;
    if (!group) return;
    group.clearLayers();

    // Actual NOAA-21 VIIRS satellite observations
    satelliteObservations.forEach((obs) => {
      const color = satelliteMarkerColor(obs);
      const radius = Math.min(9, Math.max(4, 3 + Math.log10(obs.frp + 1) * 2.5));
      const marker = L.circleMarker([obs.latitude, obs.longitude], {
        radius,
        color,
        weight: 1.5,
        fillColor: color,
        fillOpacity: obs.within_india ? 0.65 : 0.35,
      });

      marker.bindPopup(
        `<div style="min-width:220px;font-size:12px;">
          <div style="font-weight:600;color:#fbbf24;margin-bottom:4px;">Actual Satellite Observation (${obs.satellite} VIIRS)</div>
          <div>Source File: <span style="font-family:monospace;">${obs.source_file}</span></div>
          <div>FRP: <strong>${obs.frp.toFixed(2)} MW</strong> | TI4: ${obs.bright_ti4.toFixed(1)} K</div>
          <div>FIRMS Confidence: <strong>${obs.raw_confidence}</strong> (${obs.daynight === 'D' ? 'Day' : 'Night'})</div>
          <div>India Polygon: ${obs.within_india ? 'Inside India' : 'Outside India'}</div>
          <div style="color:#94a3b8;margin-top:4px;">${formatUtcTimestamp(obs.acquired_at)}</div>
        </div>`
      );

      if (onSelectObservation) {
        marker.on('click', () => onSelectObservation(obs.id));
      }
      marker.addTo(group);
    });

    // Generic detection events (simulated or non-satellite)
    detections
      .filter((det) => det.is_simulated || det.source_type !== 'firms_viirs')
      .forEach((det) => {
        const marker = L.circleMarker([det.latitude, det.longitude], {
          radius: 4,
          color: '#a78bfa',
          weight: 1,
          fillColor: '#a78bfa',
          fillOpacity: 0.7,
        });
        marker.bindPopup(
          `<div style="font-size:12px;">
            <div><strong>Detection (${formatLabel(det.source_type)})</strong></div>
            <div>Confidence: ${Math.round(det.confidence * 100)}%</div>
            <div>Type: ${det.is_simulated ? 'Simulated / Sample' : 'Observed'}</div>
            <div style="color:#94a3b8;">${formatUtcTimestamp(det.detected_at)}</div>
          </div>`
        );
        marker.addTo(group);
      });

    // Camera CV candidate detections (only when valid coordinates exist)
    cameraDetections
      .filter((cam) => cam.latitude !== null && cam.longitude !== null)
      .forEach((cam) => {
        const marker = L.circleMarker([cam.latitude as number, cam.longitude as number], {
          radius: 7,
          color: '#22d3ee',
          weight: 2,
          fillColor: '#06b6d4',
          fillOpacity: 0.75,
        });
        marker.bindPopup(
          `<div style="min-width:220px;font-size:12px;">
            <div style="font-weight:600;color:#22d3ee;margin-bottom:4px;">Candidate CV Detection (${cam.predicted_class.toUpperCase()})</div>
            <div>Camera: <span style="font-family:monospace;">${cam.camera_id ?? 'unspecified'}</span></div>
            <div>Raw Score: <strong>${(cam.raw_confidence * 100).toFixed(1)}%</strong> (uncalibrated)</div>
            <div>Model: ${cam.model_name} v${cam.model_version}</div>
            <div>Status: ${cam.processing_status} · Candidate only (unconfirmed)</div>
            <div style="color:#94a3b8;margin-top:4px;">${formatUtcTimestamp(cam.processed_at)}</div>
          </div>`
        );
        marker.addTo(group);
      });

    // Correlation links connecting associated satellite and camera coordinates
    correlationLines.forEach((line) => {
      const poly = L.polyline(
        [
          [line.satLat, line.satLon],
          [line.camLat, line.camLon],
        ],
        {
          color: '#38bdf8',
          weight: 2,
          dashArray: '5 5',
          opacity: 0.85,
        }
      );
      poly.bindPopup(
        `<div style="font-size:12px;">
          <div><strong>Provisional Evidence Association</strong></div>
          <div>Separation: ${line.distanceKm.toFixed(2)} km</div>
          <div style="color:#94a3b8;">Not a confirmed wildfire</div>
        </div>`
      );
      poly.addTo(group);
    });

    // Incidents (clearly labelled simulated vs observed)
    incidents.forEach((incident) => {
      const color = severityColorHex(incident.severity);
      const marker = L.circleMarker([incident.latitude, incident.longitude], {
        radius: 10,
        color,
        weight: 2.5,
        fillColor: color,
        fillOpacity: 0.3,
        dashArray: incident.is_simulated ? '4 3' : undefined,
      });

      marker.bindPopup(
        `<div style="min-width:210px;font-size:12px;">
          <div style="font-weight:600;margin-bottom:4px;">${incident.title}</div>
          <div>Severity: <strong>${formatLabel(incident.severity)}</strong></div>
          <div>Status: ${formatLabel(incident.incident_status)} (${formatLabel(incident.verification_status)})</div>
          <div>Record Type: <strong>${incident.is_simulated ? 'Simulated / Sample' : 'Observed'}</strong></div>
          <div style="color:#94a3b8;margin-top:4px;">${formatUtcTimestamp(incident.last_updated_at)}</div>
        </div>`
      );
      marker.addTo(group);
    });
  }, [incidents, detections, cameraDetections, satelliteObservations, correlationLines, onSelectObservation]);

  return (
    <div className="overflow-hidden rounded-lg border border-slate-800 bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 px-4 py-2.5 text-xs">
        <span className="font-medium text-slate-200">
          Geospatial Distribution (WGS 84 · India Polygon Filter)
        </span>
        <div className="flex flex-wrap items-center gap-3 text-slate-400">
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-400" /> Actual VIIRS (India)
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-slate-500" /> Actual VIIRS (Outside India)
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full border border-cyan-300 bg-cyan-500/80" /> Candidate CV (Camera)
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full border border-dashed border-red-400 bg-red-500/30" />{' '}
            Simulated Incident
          </span>
        </div>
      </div>
      <div ref={containerRef} className={`w-full ${heightClass}`} />
    </div>
  );
}
