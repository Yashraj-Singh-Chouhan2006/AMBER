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
  if (!obs.within_india) return '#64748B';
  if (obs.raw_confidence === 'high') return '#E7A93B';
  if (obs.raw_confidence === 'nominal') return '#F7D794';
  return '#65A8E8';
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
              color: '#EDF2F7',
              weight: 2,
              fillColor: '#E7A93B',
              fillOpacity: 0.15,
            }).addTo(group);
          }

          const marker = L.circleMarker([obs.latitude, obs.longitude], {
            radius,
            color: isSelected ? '#EDF2F7' : color,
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
              <div style="color:#8998A9;margin-top:4px;">${formatUtcTimestamp(obs.acquired_at)}</div>
            </div>`,
          );

          if (onSelectObservation) {
            marker.on('click', () => onSelectObservation(obs.id));
          }
          marker.addTo(group);
        } else {
          const count = cluster.items.length;
          const size = count >= 50 ? 34 : count >= 10 ? 28 : 24;
          const borderColor = cluster.hasIndia ? '#E7A93B' : '#64748B';
          const bgColor = cluster.hasIndia ? 'rgba(44, 32, 11, 0.9)' : 'rgba(23, 33, 45, 0.9)';
          const textColor = cluster.hasIndia ? '#F7D794' : '#CBD5E1';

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
            color: '#38bdf8',
            weight: 2,
            dashArray: '5 5',
            opacity: 0.85,
          },
        );
        poly.bindPopup(
          `<div style="font-size:12px;">
            <div><strong>Provisional Evidence Association</strong></div>
            <div>Separation: ${line.distanceKm.toFixed(2)} km</div>
            <div style="color:#94a3b8;">Not a confirmed wildfire</div>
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
          color: '#45C99A',
          weight: 2,
          fillColor: '#45C99A',
          fillOpacity: 0.45,
        });
        marker.bindTooltip(
          `<div class="font-mono"><strong>CV Camera</strong> · ${Math.round(det.confidence * 100)}% conf</div>`,
          { direction: 'top', opacity: 0.95, className: 'amber-tooltip' },
        );
        marker.bindPopup(
          `<div style="font-size:12px;">
            <div style="font-weight:600;color:#45C99A;">CV Camera Detection</div>
            <div>Confidence: ${Math.round(det.confidence * 100)}%</div>
            <div>Type: ${det.is_simulated ? 'Simulated / Sample' : 'Observed'}</div>
            <div style="color:#8998A9;">${formatUtcTimestamp(det.detected_at)}</div>
          </div>`,
        );
        marker.addTo(group);
      });

      // Candidate camera detections from camera_detections (only with valid coordinates)
      candidateCameraDetections.forEach((cam) => {
        const marker = L.circleMarker([cam.latitude as number, cam.longitude as number], {
          radius: 7,
          color: '#22d3ee',
          weight: 2,
          fillColor: '#06b6d4',
          fillOpacity: 0.75,
        });
        marker.bindTooltip(
          `<div class="font-mono"><strong>Candidate CV</strong> · ${cam.predicted_class.toUpperCase()} · ${(cam.raw_confidence * 100).toFixed(1)}%</div>`,
          { direction: 'top', opacity: 0.95, className: 'amber-tooltip' },
        );
        marker.bindPopup(
          `<div style="min-width:220px;font-size:12px;">
            <div style="font-weight:600;color:#22d3ee;margin-bottom:4px;">Candidate CV Detection (${cam.predicted_class.toUpperCase()})</div>
            <div>Camera: <span style="font-family:monospace;">${cam.camera_id ?? 'unspecified'}</span></div>
            <div>Raw Score: <strong>${(cam.raw_confidence * 100).toFixed(1)}%</strong> (uncalibrated)</div>
            <div>Model: ${cam.model_name} v${cam.model_version}</div>
            <div>Status: ${cam.processing_status} · Candidate only (unconfirmed)</div>
            <div style="color:#94a3b8;margin-top:4px;">${formatUtcTimestamp(cam.processed_at)}</div>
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
          color: '#65A8E8',
          weight: 2,
          fillColor: '#65A8E8',
          fillOpacity: 0.45,
        });
        marker.bindTooltip(
          `<div class="font-mono"><strong>IoT Sensor</strong> · ${Math.round(det.confidence * 100)}% conf</div>`,
          { direction: 'top', opacity: 0.95, className: 'amber-tooltip' },
        );
        marker.bindPopup(
          `<div style="font-size:12px;">
            <div style="font-weight:600;color:#65A8E8;">IoT Sensor Reading</div>
            <div>Confidence: ${Math.round(det.confidence * 100)}%</div>
            <div>Type: ${det.is_simulated ? 'Simulated / Sample' : 'Observed'}</div>
            <div style="color:#8998A9;">${formatUtcTimestamp(det.detected_at)}</div>
          </div>`,
        );
        marker.addTo(group);
      });
    }

    // Other manual/generic detections
    otherDetections.forEach((det) => {
      const marker = L.circleMarker([det.latitude, det.longitude], {
        radius: 4,
        color: '#8998A9',
        weight: 1.5,
        fillColor: '#8998A9',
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
            color: '#EDF2F7',
            weight: 2,
            fillColor: color,
            fillOpacity: 0.12,
          }).addTo(group);
        }

        const marker = L.circleMarker([incident.latitude, incident.longitude], {
          radius: 9,
          color: isSelected ? '#EDF2F7' : color,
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
            <div style="color:#8998A9;margin-top:4px;">${formatUtcTimestamp(incident.last_updated_at)}</div>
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
    <div className="overflow-hidden rounded border border-[#253241] bg-[#141C26]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#253241] bg-[#101720] px-4 py-2 text-xs">
        <div className="flex items-center gap-2">
          <Layers className="h-3.5 w-3.5 text-[#E7A93B]" />
          <span className="font-display font-semibold text-[#EDF2F7]">
            Geospatial Intelligence Map
          </span>
          <span className="hidden font-mono text-[10px] text-[#8998A9] sm:inline">
            WGS 84 · India Focus
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
          <button
            type="button"
            onClick={() => setLayers((prev) => ({ ...prev, viirs: !prev.viirs }))}
            className={`rounded border px-2 py-0.5 transition-colors ${
              layers.viirs
                ? 'border-[#E7A93B]/50 bg-[#2C200B] text-[#F7D794]'
                : 'border-[#253241] bg-[#141C26] text-[#8998A9]'
            }`}
          >
            VIIRS ({satelliteObservations.length})
          </button>
          <button
            type="button"
            onClick={() => setLayers((prev) => ({ ...prev, incidents: !prev.incidents }))}
            className={`rounded border px-2 py-0.5 transition-colors ${
              layers.incidents
                ? 'border-[#EF6262]/50 bg-[#331216] text-[#FBCACA]'
                : 'border-[#253241] bg-[#141C26] text-[#8998A9]'
            }`}
          >
            Incidents ({incidents.length})
          </button>
          <button
            type="button"
            onClick={() => setLayers((prev) => ({ ...prev, cv: !prev.cv }))}
            className={`rounded border px-2 py-0.5 transition-colors ${
              layers.cv
                ? 'border-[#45C99A]/50 bg-[#0B2920] text-[#45C99A]'
                : 'border-[#253241] bg-[#141C26] text-[#8998A9]'
            }`}
          >
            CV ({cvDetections.length + candidateCameraDetections.length})
          </button>
          <button
            type="button"
            onClick={() => setLayers((prev) => ({ ...prev, iot: !prev.iot }))}
            className={`rounded border px-2 py-0.5 transition-colors ${
              layers.iot
                ? 'border-[#65A8E8]/50 bg-[#0E2236] text-[#65A8E8]'
                : 'border-[#253241] bg-[#141C26] text-[#8998A9]'
            }`}
          >
            IoT ({iotDetections.length})
          </button>
          <button
            type="button"
            onClick={() => setLayers((prev) => ({ ...prev, correlations: !prev.correlations }))}
            className={`rounded border px-2 py-0.5 transition-colors ${
              layers.correlations
                ? 'border-[#38bdf8]/50 bg-[#0B2430] text-[#7DD3FC]'
                : 'border-[#253241] bg-[#141C26] text-[#8998A9]'
            }`}
          >
            Correlation ({correlationLines.length})
          </button>
          <button
            type="button"
            onClick={() => setClusteringEnabled((c) => !c)}
            className={`rounded border px-2 py-0.5 transition-colors ${
              clusteringEnabled
                ? 'border-[#334457] bg-[#17212D] text-[#EDF2F7]'
                : 'border-[#253241] bg-[#141C26] text-[#8998A9]'
            }`}
          >
            Cluster: {clusteringEnabled ? 'ON' : 'OFF'}
          </button>

          <select
            aria-label="Basemap provider"
            value={basemap}
            onChange={(e) => setBasemap(e.target.value as BasemapKey)}
            className="rounded border border-[#253241] bg-[#141C26] px-1.5 py-0.5 text-[10px] text-[#EDF2F7] focus:border-[#E7A93B] focus:outline-none"
          >
            <option value="esri_dark">Esri Dark Gray</option>
            <option value="osm_dark">OSM Dark</option>
            <option value="osm">OpenStreetMap</option>
          </select>

          <button
            type="button"
            onClick={handleResetIndiaView}
            title="Fit India bounds"
            className="inline-flex items-center gap-1 rounded border border-[#253241] bg-[#141C26] px-2 py-0.5 text-[#8998A9] hover:border-[#334457] hover:text-[#EDF2F7]"
          >
            <Crosshair className="h-3 w-3" />
            <span>India</span>
          </button>
        </div>
      </div>

      <div ref={containerRef} className={`w-full ${heightClass}`} />

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#253241] bg-[#101720] px-4 py-1.5 font-mono text-[10px] text-[#8998A9]">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#E7A93B]" /> Actual VIIRS (India)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#64748B]" /> Actual VIIRS (Outside)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full border border-dashed border-[#EF6262] bg-[#EF6262]/30" />{' '}
            Simulated Incident
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#45C99A]" /> CV Camera Event
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full border border-[#22d3ee] bg-[#06b6d4]/80" />{' '}
            Candidate CV
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-px w-3 border-t border-dashed border-[#38bdf8]" /> Correlation Link
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#65A8E8]" /> IoT Sensor
          </span>
        </div>
        <span>Zoom: {zoomLevel}</span>
      </div>
    </div>
  );
}
