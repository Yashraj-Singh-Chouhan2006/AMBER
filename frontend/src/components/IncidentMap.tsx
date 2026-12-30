import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { Crosshair, Layers } from 'lucide-react';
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
  selectedObservationId?: string | null;
  selectedIncidentId?: string | null;
  onSelectObservation?: (id: string) => void;
  onSelectIncident?: (incident: Incident) => void;
  heightClass?: string;
}

type BasemapKey = 'esri_dark' | 'osm_dark' | 'osm';

interface BasemapConfig {
  label: string;
  url: string;
  referenceUrl?: string;
  attribution: string;
  className?: string;
  maxZoom: number;
}

const BASEMAPS: Record<BasemapKey, BasemapConfig> = {
  esri_dark: {
    label: 'Esri Dark Gray',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
    referenceUrl:
      'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri &mdash; Esri, DeLorme, NAVTEQ',
    maxZoom: 16,
  },
  osm_dark: {
    label: 'OSM Dark',
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap contributors',
    className: 'amber-osm-dark-tile',
    maxZoom: 19,
  },
  osm: {
    label: 'OpenStreetMap',
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap contributors',
    maxZoom: 19,
  },
};

const INDIA_CENTER: [number, number] = [22.5, 79.0];
const INDIA_BOUNDS: L.LatLngBoundsExpression = [
  [6.5, 68.0],
  [35.8, 97.5],
];

function satelliteMarkerColor(obs: SatelliteObservation): string {
  if (!obs.within_india) return '#8E7397';
  if (obs.raw_confidence === 'high') return '#E7A93B';
  if (obs.raw_confidence === 'nominal') return '#FFE3A3';
  return '#A8B6FF';
}

interface ObservationCluster {
  lat: number;
  lon: number;
  items: SatelliteObservation[];
  maxFrp: number;
  hasIndia: boolean;
}

function clusterObservations(
  observations: SatelliteObservation[],
  map: L.Map,
  zoom: number,
  cellSizePx = 44,
): ObservationCluster[] {
  const buckets = new Map<string, SatelliteObservation[]>();
  for (const obs of observations) {
    const pt = map.project([obs.latitude, obs.longitude], zoom);
    const gx = Math.floor(pt.x / cellSizePx);
    const gy = Math.floor(pt.y / cellSizePx);
    const key = `${gx}:${gy}`;
    const existing = buckets.get(key);
    if (existing) {
      existing.push(obs);
    } else {
      buckets.set(key, [obs]);
    }
  }

  const clusters: ObservationCluster[] = [];
  for (const items of buckets.values()) {
    let latSum = 0;
    let lonSum = 0;
    let maxFrp = 0;
    let hasIndia = false;
    for (const item of items) {
      latSum += item.latitude;
      lonSum += item.longitude;
      if (item.frp > maxFrp) maxFrp = item.frp;
      if (item.within_india) hasIndia = true;
    }
    clusters.push({
      lat: latSum / items.length,
      lon: lonSum / items.length,
      items,
      maxFrp,
      hasIndia,
    });
  }
  return clusters;
}

export function IncidentMap({
  incidents,
  detections = [],
  cameraDetections = [],
  satelliteObservations = [],
  correlationLines = [],
  selectedObservationId = null,
  selectedIncidentId = null,
  onSelectObservation,
  onSelectIncident,
  heightClass = 'h-[440px]',
}: IncidentMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const referenceLayerRef = useRef<L.TileLayer | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  const [basemap, setBasemap] = useState<BasemapKey>('esri_dark');
  const [zoomLevel, setZoomLevel] = useState<number>(5);
  const [clusteringEnabled, setClusteringEnabled] = useState<boolean>(true);
  const [layers, setLayers] = useState({
    viirs: true,
    incidents: true,
    cv: true,
    iot: true,
    correlations: true,
  });

  const cvDetections = useMemo(
    () => detections.filter((d) => d.source_type === 'cv_camera'),
    [detections],
  );
  const iotDetections = useMemo(
    () => detections.filter((d) => d.source_type === 'iot_sensor'),
    [detections],
  );
  const otherDetections = useMemo(
    () =>
      detections.filter(
        (d) =>
          d.source_type !== 'cv_camera' &&
          d.source_type !== 'iot_sensor' &&
          (d.is_simulated || d.source_type !== 'firms_viirs'),
      ),
    [detections],
  );
  const candidateCameraDetections = useMemo(
    () => cameraDetections.filter((cam) => cam.latitude !== null && cam.longitude !== null),
    [cameraDetections],
  );

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: INDIA_CENTER,
      zoom: 5,
      minZoom: 3,
      maxZoom: 18,
      zoomControl: true,
    });

    const cfg = BASEMAPS.esri_dark;
    const tileLayer = L.tileLayer(cfg.url, {
      attribution: cfg.attribution,
      className: cfg.className,
      maxZoom: cfg.maxZoom,
    }).addTo(map);

    const refLayer = cfg.referenceUrl
      ? L.tileLayer(cfg.referenceUrl, { maxZoom: cfg.maxZoom }).addTo(map)
      : null;

    const layerGroup = L.layerGroup().addTo(map);

    map.on('zoomend', () => {
      setZoomLevel(map.getZoom());
    });

    mapRef.current = map;
    tileLayerRef.current = tileLayer;
    referenceLayerRef.current = refLayer;
    layerGroupRef.current = layerGroup;

    return () => {
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      referenceLayerRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }
    if (referenceLayerRef.current) {
      map.removeLayer(referenceLayerRef.current);
      referenceLayerRef.current = null;
    }
    const cfg = BASEMAPS[basemap];
    const nextTile = L.tileLayer(cfg.url, {
      attribution: cfg.attribution,
      className: cfg.className,
      maxZoom: cfg.maxZoom,
    }).addTo(map);
    nextTile.bringToBack();
    tileLayerRef.current = nextTile;
    if (cfg.referenceUrl) {
      const nextRef = L.tileLayer(cfg.referenceUrl, { maxZoom: cfg.maxZoom }).addTo(map);
      referenceLayerRef.current = nextRef;
    }
  }, [basemap]);

  const handleResetIndiaView = useCallback(() => {
    mapRef.current?.fitBounds(INDIA_BOUNDS, { padding: [16, 16] });
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;
    group.clearLayers();

    // 1. Actual NOAA-21 VIIRS satellite observations (clustered when zoomed out)
    if (layers.viirs && satelliteObservations.length > 0) {
      const shouldCluster = clusteringEnabled && zoomLevel < 9;
      const clusters = shouldCluster
        ? clusterObservations(satelliteObservations, map, zoomLevel)
        : satelliteObservations.map((obs) => ({
            lat: obs.latitude,
            lon: obs.longitude,
            items: [obs],
            maxFrp: obs.frp,
            hasIndia: obs.within_india,
          }));

      clusters.forEach((cluster) => {
        if (cluster.items.length === 1) {
          const obs = cluster.items[0];
          const isSelected = selectedObservationId === obs.id;
          const color = satelliteMarkerColor(obs);
          const radius = Math.min(9, Math.max(4, 3 + Math.log10(obs.frp + 1) * 2.5));

          if (isSelected) {
            L.circleMarker([obs.latitude, obs.longitude], {
              radius: radius + 6,
              color: '#FFF1E2',
              weight: 2,
              fillColor: '#E7A93B',
              fillOpacity: 0.15,
            }).addTo(group);
          }

          const marker = L.circleMarker([obs.latitude, obs.longitude], {
            radius,
            color: isSelected ? '#FFF1E2' : color,
            weight: isSelected ? 2 : 1.5,
            fillColor: color,
            fillOpacity: obs.within_india ? 0.72 : 0.4,
          });

          marker.bindTooltip(
            `<div class="font-mono"><strong>${obs.satellite} VIIRS</strong> · ${obs.frp.toFixed(1)} MW · ${obs.raw_confidence}</div>`,
            { direction: 'top', opacity: 0.95, className: 'amber-tooltip' },
          );

          marker.bindPopup(
            `<div style="min-width:220px;font-size:12px;">
              <div style="font-weight:600;color:#E7A93B;margin-bottom:4px;">Actual Satellite Observation (${obs.satellite} VIIRS)</div>
              <div>Source File: <span style="font-family:monospace;">${obs.source_file}</span></div>
              <div>FRP: <strong>${obs.frp.toFixed(2)} MW</strong> | TI4: ${obs.bright_ti4.toFixed(1)} K</div>
              <div>FIRMS Confidence: <strong>${obs.raw_confidence}</strong> (${obs.daynight === 'D' ? 'Day' : 'Night'})</div>
              <div>India Polygon: ${obs.within_india ? 'Inside India' : 'Outside India'}</div>
              <div style="color:#A78399;margin-top:4px;">${formatUtcTimestamp(obs.acquired_at)}</div>
            </div>`,
          );

          if (onSelectObservation) {
            marker.on('click', () => onSelectObservation(obs.id));
          }
          marker.addTo(group);
        } else {
          const count = cluster.items.length;
          const size = count >= 50 ? 34 : count >= 10 ? 28 : 24;
          const borderColor = cluster.hasIndia ? '#E7A93B' : '#8E7397';
          const bgColor = cluster.hasIndia ? 'rgba(50, 28, 20, 0.92)' : 'rgba(27, 14, 41, 0.92)';
          const textColor = cluster.hasIndia ? '#FFE3A3' : '#FFF1E2';

          const icon = L.divIcon({
            className: 'amber-cluster-icon',
            iconSize: [size, size],
            iconAnchor: [size / 2, size / 2],
            html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;border:1.5px solid ${borderColor};background:${bgColor};color:${textColor};display:flex;align-items:center;justify-content:center;font-family:'IBM Plex Mono',monospace;font-size:11px;font-weight:600;box-shadow:0 2px 8px rgba(0,0,0,0.55);">${count}</div>`,
          });

          const clusterMarker = L.marker([cluster.lat, cluster.lon], { icon });
          clusterMarker.bindTooltip(
            `<div class="font-mono"><strong>${count} VIIRS observations</strong> · Max FRP ${cluster.maxFrp.toFixed(1)} MW (click to zoom)</div>`,
            { direction: 'top', opacity: 0.95, className: 'amber-tooltip' },
          );
          clusterMarker.on('click', () => {
            map.setView([cluster.lat, cluster.lon], Math.min(zoomLevel + 2, 12));
          });
          clusterMarker.addTo(group);
        }
      });
    }

    // 2. Correlation links connecting associated satellite and camera coordinates
    if (layers.correlations) {
      correlationLines.forEach((line) => {
        const poly = L.polyline(
          [
            [line.satLat, line.satLon],
            [line.camLat, line.camLon],
          ],
          {
            color: '#D79BFF',
            weight: 2,
            dashArray: '5 5',
            opacity: 0.85,
          },
        );
        poly.bindPopup(
          `<div style="font-size:12px;">
            <div><strong>Provisional Evidence Association</strong></div>
            <div>Separation: ${line.distanceKm.toFixed(2)} km</div>
            <div style="color:#A78399;">Not a confirmed wildfire</div>
          </div>`,
        );
        poly.addTo(group);
      });
    }

    // 3. Camera detections (CV)
    if (layers.cv) {
      cvDetections.forEach((det) => {
        const marker = L.circleMarker([det.latitude, det.longitude], {
          radius: 5.5,
          color: '#76D7BE',
          weight: 2,
          fillColor: '#76D7BE',
          fillOpacity: 0.45,
        });
        marker.bindTooltip(
          `<div class="font-mono"><strong>CV Camera</strong> · ${Math.round(det.confidence * 100)}% conf</div>`,
          { direction: 'top', opacity: 0.95, className: 'amber-tooltip' },
        );
        marker.bindPopup(
          `<div style="font-size:12px;">
            <div style="font-weight:600;color:#76D7BE;">CV Camera Detection</div>
            <div>Confidence: ${Math.round(det.confidence * 100)}%</div>
            <div>Type: ${det.is_simulated ? 'Simulated / Sample' : 'Observed'}</div>
            <div style="color:#A78399;">${formatUtcTimestamp(det.detected_at)}</div>
          </div>`,
        );
        marker.addTo(group);
      });

      // Candidate camera detections from camera_detections (only with valid coordinates)
      candidateCameraDetections.forEach((cam) => {
        const marker = L.circleMarker([cam.latitude as number, cam.longitude as number], {
          radius: 7,
          color: '#FF8F7A',
          weight: 2,
          fillColor: '#FF6B5E',
          fillOpacity: 0.75,
        });
        marker.bindTooltip(
          `<div class="font-mono"><strong>Candidate CV</strong> · ${cam.predicted_class.toUpperCase()} · ${(cam.raw_confidence * 100).toFixed(1)}%</div>`,
          { direction: 'top', opacity: 0.95, className: 'amber-tooltip' },
        );
        marker.bindPopup(
          `<div style="min-width:220px;font-size:12px;">
            <div style="font-weight:600;color:#FFB07C;margin-bottom:4px;">Candidate CV Detection (${cam.predicted_class.toUpperCase()})</div>
            <div>Camera: <span style="font-family:monospace;">${cam.camera_id ?? 'unspecified'}</span></div>
            <div>Raw Score: <strong>${(cam.raw_confidence * 100).toFixed(1)}%</strong> (uncalibrated)</div>
            <div>Model: ${cam.model_name} v${cam.model_version}</div>
            <div>Status: ${cam.processing_status} · Candidate only (unconfirmed)</div>
            <div style="color:#A78399;margin-top:4px;">${formatUtcTimestamp(cam.processed_at)}</div>
          </div>`,
        );
        marker.addTo(group);
      });
    }

    // 4. IoT Sensor detections
    if (layers.iot) {
      iotDetections.forEach((det) => {
        const marker = L.circleMarker([det.latitude, det.longitude], {
          radius: 5.5,
          color: '#A8B6FF',
          weight: 2,
          fillColor: '#A8B6FF',
          fillOpacity: 0.45,
        });
        marker.bindTooltip(
          `<div class="font-mono"><strong>IoT Sensor</strong> · ${Math.round(det.confidence * 100)}% conf</div>`,
          { direction: 'top', opacity: 0.95, className: 'amber-tooltip' },
        );
        marker.bindPopup(
          `<div style="font-size:12px;">
            <div style="font-weight:600;color:#A8B6FF;">IoT Sensor Reading</div>
            <div>Confidence: ${Math.round(det.confidence * 100)}%</div>
            <div>Type: ${det.is_simulated ? 'Simulated / Sample' : 'Observed'}</div>
            <div style="color:#A78399;">${formatUtcTimestamp(det.detected_at)}</div>
          </div>`,
        );
        marker.addTo(group);
      });
    }

    // Other manual/generic detections
    otherDetections.forEach((det) => {
      const marker = L.circleMarker([det.latitude, det.longitude], {
        radius: 4,
        color: '#8E7397',
        weight: 1.5,
        fillColor: '#8E7397',
        fillOpacity: 0.5,
      });
      marker.bindTooltip(
        `<div class="font-mono">${formatLabel(det.source_type)} · ${Math.round(det.confidence * 100)}%</div>`,
        { direction: 'top', opacity: 0.95, className: 'amber-tooltip' },
      );
      marker.addTo(group);
    });

    // 4. Incidents (simulated vs observed clearly distinguished)
    if (layers.incidents) {
      incidents.forEach((incident) => {
        const isSelected = selectedIncidentId === incident.id;
        const color = severityColorHex(incident.severity);

        if (isSelected) {
          L.circleMarker([incident.latitude, incident.longitude], {
            radius: 15,
            color: '#FFF1E2',
            weight: 2,
            fillColor: color,
            fillOpacity: 0.12,
          }).addTo(group);
        }

        const marker = L.circleMarker([incident.latitude, incident.longitude], {
          radius: 9,
          color: isSelected ? '#FFF1E2' : color,
          weight: 2.5,
          fillColor: color,
          fillOpacity: 0.28,
          dashArray: incident.is_simulated ? '4 3' : undefined,
        });

        marker.bindTooltip(
          `<div class="font-mono"><strong>${incident.is_simulated ? '[SIM] ' : ''}${incident.title}</strong> · ${formatLabel(incident.severity)}</div>`,
          { direction: 'top', opacity: 0.95, className: 'amber-tooltip' },
        );

        marker.bindPopup(
          `<div style="min-width:210px;font-size:12px;">
            <div style="font-weight:600;margin-bottom:4px;">${incident.title}</div>
            <div>Severity: <strong>${formatLabel(incident.severity)}</strong></div>
            <div>Status: ${formatLabel(incident.incident_status)} (${formatLabel(incident.verification_status)})</div>
            <div>Record Type: <strong>${incident.is_simulated ? 'Simulated / Sample' : 'Observed'}</strong></div>
            <div style="color:#A78399;margin-top:4px;">${formatUtcTimestamp(incident.last_updated_at)}</div>
          </div>`,
        );

        if (onSelectIncident) {
          marker.on('click', () => onSelectIncident(incident));
        }
        marker.addTo(group);
      });
    }
  }, [
    incidents,
    cvDetections,
    candidateCameraDetections,
    iotDetections,
    otherDetections,
    satelliteObservations,
    correlationLines,
    selectedObservationId,
    selectedIncidentId,
    onSelectObservation,
    onSelectIncident,
    layers,
    clusteringEnabled,
    zoomLevel,
  ]);

  return (
    <div className="amber-panel overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#382B24] bg-[#181311]/90 px-4 py-2.5 text-xs">
        <div className="flex items-center gap-2.5">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-gold/25 bg-gold/10 text-gold">
            <Layers aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.9} />
          </span>
          <span className="font-display text-[15px] font-semibold tracking-[-0.01em] text-ink">
            Geospatial Intelligence Map
          </span>
          <span className="hidden font-mono text-[10px] text-ink-faint sm:inline">
            WGS 84 · India Focus
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
          <button
            type="button"
            aria-pressed={layers.viirs}
            onClick={() => setLayers((prev) => ({ ...prev, viirs: !prev.viirs }))}
            className={`rounded-md border px-2 py-1 transition-[background-color,border-color,color,scale] duration-300 ease-out-expo active:scale-95 ${
              layers.viirs
                ? 'border-gold/50 bg-gold/15 text-sun shadow-[inset_0_1px_0_rgba(255,236,200,0.12)]'
                : 'border-line/70 bg-white/[0.02] text-ink-faint hover:border-line-strong hover:text-ink'
            }`}
          >
            VIIRS ({satelliteObservations.length})
          </button>
          <button
            type="button"
            aria-pressed={layers.incidents}
            onClick={() => setLayers((prev) => ({ ...prev, incidents: !prev.incidents }))}
            className={`rounded-md border px-2 py-1 transition-[background-color,border-color,color,scale] duration-300 ease-out-expo active:scale-95 ${
              layers.incidents
                ? 'border-coral/50 bg-coral/15 text-peach shadow-[inset_0_1px_0_rgba(255,236,200,0.12)]'
                : 'border-line/70 bg-white/[0.02] text-ink-faint hover:border-line-strong hover:text-ink'
            }`}
          >
            Incidents ({incidents.length})
          </button>
          <button
            type="button"
            aria-pressed={layers.cv}
            onClick={() => setLayers((prev) => ({ ...prev, cv: !prev.cv }))}
            className={`rounded-md border px-2 py-1 transition-[background-color,border-color,color,scale] duration-300 ease-out-expo active:scale-95 ${
              layers.cv
                ? 'border-mint/50 bg-mint/15 text-mint shadow-[inset_0_1px_0_rgba(255,236,200,0.12)]'
                : 'border-line/70 bg-white/[0.02] text-ink-faint hover:border-line-strong hover:text-ink'
            }`}
          >
            CV ({cvDetections.length + candidateCameraDetections.length})
          </button>
          <button
            type="button"
            aria-pressed={layers.iot}
            onClick={() => setLayers((prev) => ({ ...prev, iot: !prev.iot }))}
            className={`rounded-md border px-2 py-1 transition-[background-color,border-color,color,scale] duration-300 ease-out-expo active:scale-95 ${
              layers.iot
                ? 'border-periwinkle/50 bg-periwinkle/15 text-periwinkle shadow-[inset_0_1px_0_rgba(255,236,200,0.12)]'
                : 'border-line/70 bg-white/[0.02] text-ink-faint hover:border-line-strong hover:text-ink'
            }`}
          >
            IoT ({iotDetections.length})
          </button>
          <button
            type="button"
            aria-pressed={layers.correlations}
            onClick={() => setLayers((prev) => ({ ...prev, correlations: !prev.correlations }))}
            className={`rounded-md border px-2 py-1 transition-[background-color,border-color,color,scale] duration-300 ease-out-expo active:scale-95 ${
              layers.correlations
                ? 'border-orchid/50 bg-orchid/15 text-orchid shadow-[inset_0_1px_0_rgba(255,236,200,0.12)]'
                : 'border-line/70 bg-white/[0.02] text-ink-faint hover:border-line-strong hover:text-ink'
            }`}
          >
            Correlation ({correlationLines.length})
          </button>
          <button
            type="button"
            aria-pressed={clusteringEnabled}
            onClick={() => setClusteringEnabled((c) => !c)}
            className={`rounded-md border px-2 py-1 transition-[background-color,border-color,color,scale] duration-300 ease-out-expo active:scale-95 ${
              clusteringEnabled
                ? 'border-line-strong bg-white/[0.07] text-ink'
                : 'border-line/70 bg-white/[0.02] text-ink-faint hover:border-line-strong hover:text-ink'
            }`}
          >
            Cluster: {clusteringEnabled ? 'ON' : 'OFF'}
          </button>

          <select
            aria-label="Basemap provider"
            value={basemap}
            onChange={(e) => setBasemap(e.target.value as BasemapKey)}
            className="map-control-select"
          >
            <option value="esri_dark">Esri Dark Gray</option>
            <option value="osm_dark">OSM Dark</option>
            <option value="osm">OpenStreetMap</option>
          </select>

          <button
            type="button"
            onClick={handleResetIndiaView}
            title="Fit India bounds"
            className="inline-flex items-center gap-1 rounded-md border border-line/70 bg-white/[0.02] px-2 py-1 text-ink-faint transition-[background-color,border-color,color,scale] duration-300 ease-out-expo hover:border-sun/40 hover:bg-sun/[0.06] hover:text-ink active:scale-95"
          >
            <Crosshair aria-hidden="true" className="h-3 w-3" />
            <span>India</span>
          </button>
        </div>
      </div>

      <div ref={containerRef} className={`w-full ${heightClass}`} />

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line/60 bg-[#170c24]/75 px-4 py-2 font-mono text-[10px] text-ink-faint">
        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#E7A93B]" /> Actual VIIRS (India)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#8E7397]" /> Actual VIIRS (Outside)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full border border-dashed border-coral bg-coral/30" />{' '}
            Simulated Incident
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#76D7BE]" /> CV Camera Event
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full border border-[#FF8F7A] bg-[#FF6B5E]/80" />{' '}
            Candidate CV
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-px w-3 border-t border-dashed border-[#D79BFF]" /> Correlation Link
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#A8B6FF]" /> IoT Sensor
          </span>
        </div>
        <span className="tabular-nums">Zoom: {zoomLevel}</span>
      </div>
    </div>
  );
}
