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
  minFrp: string;
  limit: number;
  regionPreset: string;
  minLat?: number;
  maxLat?: number;
  minLon?: number;
  maxLon?: number;
}

export interface PartialErrors {
  health?: string;
  summary?: string;
  incidents?: string;
  detections?: string;
  cameraDetections?: string;
  alerts?: string;
  satelliteObservations?: string;
  satelliteStats?: string;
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
  partialErrors: PartialErrors;
  refresh: () => Promise<void>;
  createIncident: (payload: IncidentCreatePayload) => Promise<void>;
}

function settledError(result: PromiseSettledResult<unknown>): string | undefined {
  if (result.status === 'fulfilled') return undefined;
  return result.reason instanceof Error ? result.reason.message : 'Request failed';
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
    minFrp: '',
    limit: SATELLITE_DISPLAY_LIMIT,
    regionPreset: 'all_india',
  });
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [partialErrors, setPartialErrors] = useState<PartialErrors>({});
  const [refreshTick, setRefreshTick] = useState<number>(0);

  const loadAll = useCallback(async (filters: SatelliteFilterState) => {
    const parsedMinFrp = filters.minFrp.trim() !== '' ? Number(filters.minFrp) : undefined;
    const validMinFrp =
      parsedMinFrp !== undefined && !Number.isNaN(parsedMinFrp) && parsedMinFrp >= 0
        ? parsedMinFrp
        : undefined;

    const results = await Promise.allSettled([
      amberApi.getHealth(),
      amberApi.getDashboardSummary(),
      amberApi.getIncidents({ limit: 200 }),
      amberApi.getDetections({ limit: 200 }),
      amberApi.getCvDetections({ limit: 100 }),
      amberApi.getAlerts({ limit: 100 }),
      amberApi.getSatelliteObservations({
        within_india: filters.withinIndia,
        start_date: filters.date || undefined,
        end_date: filters.date || undefined,
        confidence: filters.confidence || undefined,
        min_frp: validMinFrp,
        min_lat: filters.minLat,
        max_lat: filters.maxLat,
        min_lon: filters.minLon,
        max_lon: filters.maxLon,
        limit: filters.limit,
      }),
      amberApi.getSatelliteStats(),
    ]);

    const [
      healthRes,
      summaryRes,
      incidentsRes,
      detectionsRes,
      camDetectionsRes,
      alertsRes,
      satObsRes,
      satStatsRes,
    ] = results;

    if (healthRes.status === 'fulfilled') setHealth(healthRes.value);
    if (summaryRes.status === 'fulfilled') setSummary(summaryRes.value);
    if (incidentsRes.status === 'fulfilled') setIncidents(incidentsRes.value);
    if (detectionsRes.status === 'fulfilled') setDetections(detectionsRes.value);
    if (camDetectionsRes.status === 'fulfilled') setCameraDetections(camDetectionsRes.value);
    if (alertsRes.status === 'fulfilled') setAlerts(alertsRes.value);
    if (satObsRes.status === 'fulfilled') setSatelliteObservations(satObsRes.value);
    if (satStatsRes.status === 'fulfilled') setSatelliteStats(satStatsRes.value);

    const nextPartial: PartialErrors = {
      health: settledError(healthRes),
      summary: settledError(summaryRes),
      incidents: settledError(incidentsRes),
      detections: settledError(detectionsRes),
      cameraDetections: settledError(camDetectionsRes),
      alerts: settledError(alertsRes),
      satelliteObservations: settledError(satObsRes),
      satelliteStats: settledError(satStatsRes),
    };
    setPartialErrors(nextPartial);

    const allFailed = results.every((r) => r.status === 'rejected');
    if (allFailed) {
      setError(
        nextPartial.health ?? nextPartial.summary ?? 'Failed to connect to AMBER backend',
      );
    } else {
      setError(null);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    const run = async () => {
      if (!active) return;
      await loadAll(satelliteFilters);
    };
    void run();
    return () => {
      active = false;
    };
  }, [loadAll, satelliteFilters, refreshTick]);

  const refresh = useCallback(async () => {
    setLoading(true);
    setRefreshTick((t) => t + 1);
  }, []);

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
        err instanceof Error ? err.message : 'Failed to load observation details',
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
    [refresh],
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
    partialErrors,
    refresh,
    createIncident,
  };
}
