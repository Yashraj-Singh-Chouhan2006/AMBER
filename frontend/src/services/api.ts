import type {
  AlertAuthorizePayload,
  AlertCreatePayload,
  AlertItem,
  CameraDetectionRecord,
  CorrelationRunResponse,
  CVDetectResponse,
  CVHealthStatus,
  CVImageInferenceResponse,
  CVModelInfo,
  DashboardSummary,
  DetectionEvent,
  EvidenceCorrelation,
  EvidenceCorrelationDetail,
  EvidenceInvestigateResponse,
  HealthStatus,
  Incident,
  IncidentCreatePayload,
  IncidentDetail,
  IncidentEvidenceLink,
  IncidentEvidenceLinkCreate,
  IncidentUpdatePayload,
  IngestionRun,
  LiveFrameInferResponse,
  LiveSessionRead,
  LiveSessionStartPayload,
  OperatorAuditLog,
  RTSPStatusResponse,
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
  getIncidentDetail: (id: string) =>
    request<IncidentDetail>(`/incidents/${encodeURIComponent(id)}/detail`),
  createIncident: (payload: IncidentCreatePayload, operatorId?: string) =>
    request<Incident>('/incidents', {
      method: 'POST',
      headers: operatorId ? { 'X-Operator-Id': operatorId } : undefined,
      body: JSON.stringify(payload),
    }),
  updateIncident: (id: string, payload: IncidentUpdatePayload, operatorId: string) =>
    request<Incident>(`/incidents/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'X-Operator-Id': operatorId },
      body: JSON.stringify(payload),
    }),
  linkIncidentEvidence: (
    id: string,
    payload: IncidentEvidenceLinkCreate,
    operatorId: string,
  ) =>
    request<IncidentEvidenceLink>(`/incidents/${encodeURIComponent(id)}/evidence`, {
      method: 'POST',
      headers: { 'X-Operator-Id': operatorId },
      body: JSON.stringify(payload),
    }),
  getIncidentAudit: (id: string) =>
    request<OperatorAuditLog[]>(`/incidents/${encodeURIComponent(id)}/audit`),
  investigateEvidence: (params?: {
    start_date?: string;
    end_date?: string;
    within_india?: boolean;
    confidence?: string;
    predicted_class?: string;
    limit?: number;
  }) => request<EvidenceInvestigateResponse>(`/evidence/investigate${buildQuery(params)}`),
  getDetections: (params?: { source_type?: string; limit?: number; offset?: number }) =>
    request<DetectionEvent[]>(`/detections${buildQuery(params)}`),
  getAlerts: (params?: { limit?: number; offset?: number }) =>
    request<AlertItem[]>(`/alerts${buildQuery(params)}`),
  createAlert: (payload: AlertCreatePayload, operatorId?: string) =>
    request<AlertItem>('/alerts', {
      method: 'POST',
      headers: operatorId ? { 'X-Operator-Id': operatorId } : undefined,
      body: JSON.stringify(payload),
    }),
  authorizeAlert: (id: string, payload: AlertAuthorizePayload, operatorId: string) =>
    request<AlertItem>(`/alerts/${encodeURIComponent(id)}/authorize`, {
      method: 'POST',
      headers: { 'X-Operator-Id': operatorId },
      body: JSON.stringify(payload),
    }),
  getAlertAudit: (id: string) =>
    request<OperatorAuditLog[]>(`/alerts/${encodeURIComponent(id)}/audit`),
  getCoordinateContext: (latitude: number, longitude: number) =>
    request<{
      latitude: number;
      longitude: number;
      within_india: boolean;
      india_region: string;
      nearest_reference_hub: { name: string; state: string; distance_km: number };
      worldcover_tile: { filename: string; present_locally: boolean };
    }>(`/evidence/context${buildQuery({ latitude, longitude })}`),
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
  ingestLiveFirmsConstellation: (dayRange = 1) =>
    request<{
      sources: string[];
      total_downloaded: number;
      total_ingested: number;
      total_duplicates: number;
      total_india: number;
    }>('/satellite/ingest/firms/constellation', {
      method: 'POST',
      body: JSON.stringify({ day_range: dayRange }),
    }),
  getCvHealth: () => request<CVHealthStatus>('/cv/health'),
  getCvModels: () => request<CVModelInfo[]>('/cv/models'),
  getCvDetections: (params?: {
    camera_id?: string;
    predicted_class?: string;
    limit?: number;
    offset?: number;
  }) => {
    const query = new URLSearchParams();
    if (params?.camera_id) query.set('camera_id', params.camera_id);
    if (params?.predicted_class) query.set('predicted_class', params.predicted_class);
    if (params?.limit !== undefined) query.set('limit', String(params.limit));
    if (params?.offset !== undefined) query.set('offset', String(params.offset));
    const qs = query.toString();
    return request<CameraDetectionRecord[]>(`/cv/detections${qs ? `?${qs}` : ''}`);
  },
  getCvDetectionById: (id: string) =>
    request<CameraDetectionRecord>(`/cv/detections/${id}`),
  runCorrelation: (payload: {
    spatial_radius_km: number;
    temporal_window_minutes: number;
    india_only: boolean;
    camera_id?: string;
  }) =>
    request<CorrelationRunResponse>('/correlation/run', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getCorrelations: (params?: {
    start_date?: string;
    end_date?: string;
    source?: string;
    camera_id?: string;
    limit?: number;
  }) => {
    const query = new URLSearchParams();
    if (params?.start_date) query.set('start_date', params.start_date);
    if (params?.end_date) query.set('end_date', params.end_date);
    if (params?.source) query.set('source', params.source);
    if (params?.camera_id) query.set('camera_id', params.camera_id);
    if (params?.limit !== undefined) query.set('limit', String(params.limit));
    const qs = query.toString();
    return request<EvidenceCorrelation[]>(`/correlation${qs ? `?${qs}` : ''}`);
  },
  getCorrelationDetail: (id: string) =>
    request<EvidenceCorrelationDetail>(`/correlation/${id}`),
  getObservationCorrelations: (id: string, source?: 'satellite' | 'camera') =>
    request<EvidenceCorrelation[]>(
      `/correlation/observation/${id}${source ? `?source=${source}` : ''}`
    ),
  detectCv: async (formData: FormData): Promise<CVDetectResponse> => {
    const response = await fetch(`${API_BASE}/cv/detect`, {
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
    return (await response.json()) as CVDetectResponse;
  },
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
  startLiveSession: (payload: LiveSessionStartPayload) =>
    request<LiveSessionRead>('/cv/live/sessions/start', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  stopLiveSession: (sessionId: string) =>
    request<LiveSessionRead>(`/cv/live/sessions/${encodeURIComponent(sessionId)}/stop`, {
      method: 'POST',
    }),
  listLiveSessions: () => request<LiveSessionRead[]>('/cv/live/sessions'),
  getRtspStatus: () => request<RTSPStatusResponse>('/cv/rtsp/status'),
  inferLiveFrame: async (formData: FormData): Promise<LiveFrameInferResponse> => {
    const response = await fetch(`${API_BASE}/cv/live/frame`, {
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
    return (await response.json()) as LiveFrameInferResponse;
  },
};
