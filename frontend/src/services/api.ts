import type {
  AlertItem,
  CVImageInferenceResponse,
  CVModelInfo,
  DashboardSummary,
  DetectionEvent,
  HealthStatus,
  Incident,
  IncidentCreatePayload,
  IngestionRun,
  SatelliteObservation,
  SatelliteObservationDetail,
  SatelliteStats,
} from '../types/amber';

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? '/api/v1';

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
    try {
      const body = await response.json();
      if (body?.error?.message) {
        message = body.error.message;
      }
    } catch {
      // Ignore JSON parse error on non-JSON failure responses
    }
    throw new Error(message);
  }

  return (await response.json()) as T;
}

export const amberApi = {
  getHealth: () => request<HealthStatus>('/health'),
  getDashboardSummary: () => request<DashboardSummary>('/dashboard/summary'),
  getIncidents: (params?: { status?: string; severity?: string }) => {
    const query = new URLSearchParams();
    if (params?.status) query.set('status', params.status);
    if (params?.severity) query.set('severity', params.severity);
    const qs = query.toString();
    return request<Incident[]>(`/incidents${qs ? `?${qs}` : ''}`);
  },
  createIncident: (payload: IncidentCreatePayload) =>
    request<Incident>('/incidents', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getDetections: () => request<DetectionEvent[]>('/detections'),
  getAlerts: () => request<AlertItem[]>('/alerts'),
  getSatelliteFiles: () => request<string[]>('/satellite/files'),
  getSatelliteStats: () => request<SatelliteStats>('/satellite/stats'),
  getSatelliteObservations: (params?: {
    within_india?: boolean;
    start_date?: string;
    end_date?: string;
    confidence?: string;
    min_frp?: number;
    limit?: number;
  }) => {
    const query = new URLSearchParams();
    if (params?.within_india !== undefined) {
      query.set('within_india', String(params.within_india));
    }
    if (params?.start_date) query.set('start_date', params.start_date);
    if (params?.end_date) query.set('end_date', params.end_date);
    if (params?.confidence) query.set('confidence', params.confidence);
    if (params?.min_frp !== undefined) query.set('min_frp', String(params.min_frp));
    if (params?.limit !== undefined) query.set('limit', String(params.limit));
    const qs = query.toString();
    return request<SatelliteObservation[]>(`/satellite/observations${qs ? `?${qs}` : ''}`);
  },
  getSatelliteObservationDetail: (id: string) =>
    request<SatelliteObservationDetail>(`/satellite/observations/${id}`),
  ingestSatelliteFile: (filename: string) =>
    request<IngestionRun>('/satellite/ingest', {
      method: 'POST',
      body: JSON.stringify({ filename }),
    }),
  getCvModels: () => request<CVModelInfo[]>('/cv/models'),
  detectCvImage: async (formData: FormData): Promise<CVImageInferenceResponse> => {
    const response = await fetch(`${API_BASE}/cv/detect/image`, {
      method: 'POST',
      body: formData,
    });
    if (!response.ok) {
      let message = `HTTP ${response.status}`;
      try {
        const body = await response.json();
        if (body?.error?.message) {
          message = body.error.message;
        }
      } catch {
        // Ignore parse error
      }
      throw new Error(message);
    }
    return (await response.json()) as CVImageInferenceResponse;
  },
};
