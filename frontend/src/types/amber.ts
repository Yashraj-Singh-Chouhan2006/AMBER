export type SeverityLevel = 'low' | 'medium' | 'high' | 'critical';
export type IncidentStatus = 'open' | 'monitoring' | 'verified' | 'contained' | 'closed' | 'false_alarm';
export type VerificationStatus = 'unverified' | 'pending' | 'verified' | 'disputed';
export type SourceType = 'firms_viirs' | 'cv_camera' | 'iot_sensor' | 'manual';
export type AlertLevel = 'level_0_info' | 'level_1_watch' | 'level_2_verified' | 'level_3_emergency';

export interface HealthStatus {
  status: string;
  service: string;
  version: string;
  database: string;
  timestamp: string;
}

export interface Incident {
  id: string;
  title: string;
  latitude: number;
  longitude: number;
  first_detected_at: string;
  last_updated_at: string;
  verification_status: VerificationStatus;
  severity: SeverityLevel;
  confidence: number;
  incident_status: IncidentStatus;
  supporting_evidence: Record<string, unknown>;
  is_simulated: boolean;
}

export interface IncidentCreatePayload {
  title: string;
  latitude: number;
  longitude: number;
  verification_status?: VerificationStatus;
  severity: SeverityLevel;
  confidence: number;
  incident_status?: IncidentStatus;
  supporting_evidence?: Record<string, unknown>;
  is_simulated: boolean;
}

export interface DetectionEvent {
  id: string;
  source_type: SourceType;
  latitude: number;
  longitude: number;
  detected_at: string;
  received_at: string;
  confidence: number;
  evidence: Record<string, unknown>;
  metadata: Record<string, unknown>;
  processing_status: string;
  is_simulated: boolean;
}

export interface AlertItem {
  id: string;
  incident_id: string;
  alert_level: AlertLevel;
  message: string;
  approval_status: string;
  approved_by: string | null;
  approved_at: string | null;
  delivery_status: string;
  created_at: string;
}

export interface AlertCreatePayload {
  incident_id: string;
  alert_level: AlertLevel;
  message: string;
}

export interface DashboardSummary {
  total_incidents: number;
  active_incidents: number;
  total_detections: number;
  total_alerts: number;
  pending_alerts: number;
  simulated_incidents: number;
  severity_breakdown: Record<SeverityLevel, number>;
  source_breakdown: Record<SourceType, number>;
}

export interface SatelliteObservation {
  id: string;
  observation_hash: string;
  ingestion_run_id: string;
  detection_event_id: string | null;
  satellite: string;
  latitude: number;
  longitude: number;
  bright_ti4: number;
  bright_ti5: number;
  frp: number;
  raw_confidence: 'low' | 'nominal' | 'high' | string;
  acquired_at: string;
  daynight: 'D' | 'N' | string;
  scan: number;
  track: number;
  version: string;
  within_india: boolean;
  source_file: string;
  processing_status: string;
  ingested_at: string;
}

export interface SatelliteObservationRevision {
  id: string;
  observation_id: string;
  ingestion_run_id: string;
  revision_number: number;
  version: string;
  bright_ti4: number;
  bright_ti5: number;
  frp: number;
  raw_confidence: string;
  source_file: string;
  raw_record: Record<string, unknown>;
  recorded_at: string;
}

export interface SatelliteObservationDetail extends SatelliteObservation {
  raw_record: Record<string, unknown>;
  revisions: SatelliteObservationRevision[];
}

export interface IngestionRun {
  id: string;
  source_file: string;
  started_at: string;
  completed_at: string | null;
  status: string;
  total_rows: number;
  valid_rows: number;
  india_rows: number;
  outside_india_rows: number;
  duplicate_rows: number;
  updated_rows: number;
  malformed_rows: number;
  created_detections: number;
  error_summary: Array<{ row_number: number; reason: string }>;
}

export interface SatelliteStats {
  total_observations: number;
  india_observations: number;
  outside_india_observations: number;
  linked_detection_events: number;
  avg_frp_mw: number | null;
  max_frp_mw: number | null;
  confidence_breakdown: Record<string, number>;
  recent_ingestion_runs: IngestionRun[];
}

export interface SatelliteIngestPayload {
  filename: string;
  create_detection_events?: boolean;
  detection_india_only?: boolean;
}

export interface SatelliteObservationQuery {
  within_india?: boolean;
  start_date?: string;
  end_date?: string;
  confidence?: string;
  min_frp?: number;
  min_lat?: number;
  max_lat?: number;
  min_lon?: number;
  max_lon?: number;
  limit?: number;
  offset?: number;
}
