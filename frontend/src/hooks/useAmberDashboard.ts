import { useCallback, useEffect, useState } from 'react';
import { amberApi } from '../services/api';
import type {
  AlertItem,
  CameraDetectionRecord,
  DashboardSummary,
  DetectionEvent,
  HealthStatus,
  Incident,
  IncidentCreatePayload,
  SatelliteObservation,
  SatelliteObservationDetail,
  SatelliteStats,
} from '../types/amber';

export const SATELLITE_DISPLAY_LIMIT = 500;

export interface SatelliteFilterState {
  withinIndia: boolean | undefined;
  date: string;
  confidence: string;
}

export interface AmberDashboardState {
  health: HealthStatus | null;
  summary: DashboardSummary | null;
  incidents: Incident[];
  detections: DetectionEvent[];
  cameraDetections: CameraDetectionRecord[];
  alerts: AlertItem[];
  satelliteObservations: SatelliteObservation[];
  satelliteStats: SatelliteStats | null;
  selectedObservation: SatelliteObservationDetail | null;
  detailError: string | null;
  detailLoading: boolean;
  satelliteFilters: SatelliteFilterState;
  setSatelliteFilters: (next: SatelliteFilterState) => void;
  selectObservation: (id: string | null) => Promise<void>;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  createIncident: (payload: IncidentCreatePayload) => Promise<void>;
}

export function useAmberDashboard(): AmberDashboardState {
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [detections, setDetections] = useState<DetectionEvent[]>([]);
  const [cameraDetections, setCameraDetections] = useState<CameraDetectionRecord[]>([]);
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [satelliteObservations, setSatelliteObservations] = useState<SatelliteObservation[]>([]);
  const [satelliteStats, setSatelliteStats] = useState<SatelliteStats | null>(null);
  const [selectedObservation, setSelectedObservation] =
    useState<SatelliteObservationDetail | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [detailLoading, setDetailLoading] = useState<boolean>(false);
  const [satelliteFilters, setSatelliteFilters] = useState<SatelliteFilterState>({
    withinIndia: true,
    date: '',
    confidence: '',
  });
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [
        healthRes,
        summaryRes,
        incidentsRes,
        detectionsRes,
        camDetectionsRes,
        alertsRes,
        satObsRes,
        satStatsRes,
      ] = await Promise.all([
        amberApi.getHealth(),
        amberApi.getDashboardSummary(),
        amberApi.getIncidents(),
        amberApi.getDetections(),
        amberApi.getCvDetections({ limit: 100 }).catch(() => [] as CameraDetectionRecord[]),
        amberApi.getAlerts(),
        amberApi.getSatelliteObservations({
          within_india: satelliteFilters.withinIndia,
          start_date: satelliteFilters.date || undefined,
          end_date: satelliteFilters.date || undefined,
          confidence: satelliteFilters.confidence || undefined,
          limit: SATELLITE_DISPLAY_LIMIT,
        }),
        amberApi.getSatelliteStats(),
      ]);
      setHealth(healthRes);
      setSummary(summaryRes);
      setIncidents(incidentsRes);
      setDetections(detectionsRes);
      setCameraDetections(camDetectionsRes);
      setAlerts(alertsRes);
      setSatelliteObservations(satObsRes);
      setSatelliteStats(satStatsRes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to connect to AMBER backend');
    } finally {
      setLoading(false);
    }
  }, [satelliteFilters]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const selectObservation = useCallback(async (id: string | null) => {
    setDetailError(null);
    if (!id) {
      setSelectedObservation(null);
      return;
    }
    setDetailLoading(true);
    try {
      const detail = await amberApi.getSatelliteObservationDetail(id);
      setSelectedObservation(detail);
    } catch (err) {
      setSelectedObservation(null);
      setDetailError(
        err instanceof Error ? err.message : 'Failed to load observation details'
      );
    } finally {
      setDetailLoading(false);
    }
  }, []);

  const createIncident = useCallback(
    async (payload: IncidentCreatePayload) => {
      await amberApi.createIncident(payload);
      await refresh();
    },
    [refresh]
  );

  return {
    health,
    summary,
    incidents,
    detections,
    cameraDetections,
    alerts,
    satelliteObservations,
    satelliteStats,
    selectedObservation,
    detailError,
    detailLoading,
    satelliteFilters,
    setSatelliteFilters,
    selectObservation,
    loading,
    error,
    refresh,
    createIncident,
  };
}
