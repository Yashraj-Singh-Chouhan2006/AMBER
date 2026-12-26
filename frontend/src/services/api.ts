import type {
  AlertCreatePayload,
  AlertItem,
  DashboardSummary,
  DetectionEvent,
  HealthStatus,
  Incident,
  IncidentCreatePayload,
  IngestionRun,
  SatelliteIngestPayload,
  SatelliteObservation,
  SatelliteObservationDetail,
  SatelliteObservationQuery,
  SatelliteStats,
} from '../types/amber';

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? '/api/v1';

export class AmberApiError extends Error {
  status: number;
  code: string;
  details: unknown;

  constructor(message: string, status: number, code = 'API_ERROR', details: unknown = null) {
    super(message);
    this.name = 'AmberApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

function buildQuery(params?: Record<string, string | number | boolean | undefined | null>): string {
  if (!params) return '';
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      query.set(key, String(value));
    }
  });
  const qs = query.toString();
  return qs ? `?${qs}` : '';
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
    ...init,
  });

  if (!response.ok) {
    let message = `HTTP ${response.status}`;
    let code = 'HTTP_ERROR';
    let details: unknown = null;
    try {
      const body = await response.json();
      if (body?.error?.message) {
        message = body.error.message;
        code = body.error.code ?? code;
        details = body.error.details ?? null;
      }
    } catch {
      // Ignore JSON parse error on non-JSON failure responses
    }
    throw new AmberApiError(message, response.status, code, details);
  }

  return (await response.json()) as T;
}

export const amberApi = {
  getHealth: () => request<HealthStatus>('/health'),
  getDashboardSummary: () => request<DashboardSummary>('/dashboard/summary'),
  getIncidents: (params?: {
    status?: string;
    severity?: string;
    limit?: number;
    offset?: number;
  }) => request<Incident[]>(`/incidents${buildQuery(params)}`),
  getIncidentById: (id: string) => request<Incident>(`/incidents/${encodeURIComponent(id)}`),
  createIncident: (payload: IncidentCreatePayload) =>
    request<Incident>('/incidents', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getDetections: (params?: { source_type?: string; limit?: number; offset?: number }) =>
    request<DetectionEvent[]>(`/detections${buildQuery(params)}`),
  getAlerts: (params?: { limit?: number; offset?: number }) =>
    request<AlertItem[]>(`/alerts${buildQuery(params)}`),
  createAlert: (payload: AlertCreatePayload) =>
    request<AlertItem>('/alerts', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getSatelliteFiles: () => request<string[]>('/satellite/files'),
  getSatelliteStats: () => request<SatelliteStats>('/satellite/stats'),
  getSatelliteObservations: (params?: SatelliteObservationQuery) =>
    request<SatelliteObservation[]>(
      `/satellite/observations${buildQuery(
        params as Record<string, string | number | boolean | undefined>,
      )}`,
    ),
  getSatelliteObservationDetail: (id: string) =>
    request<SatelliteObservationDetail>(`/satellite/observations/${encodeURIComponent(id)}`),
  ingestSatelliteFile: (payload: SatelliteIngestPayload) =>
    request<IngestionRun>('/satellite/ingest', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};
