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
  description?: string | null;
  created_by?: string | null;
  investigation_notes?: string | null;
  supporting_evidence: Record<string, unknown>;
  is_simulated: boolean;
}

export interface IncidentEvidenceLinkCreate {
  evidence_type: 'satellite_observation' | 'camera_detection' | 'evidence_correlation' | 'detection_event';
  evidence_id: string;
  notes?: string;
}

export interface IncidentEvidenceLink {
  id: string;
  incident_id: string;
  evidence_type: string;
  evidence_id: string;
  linked_by: string | null;
  notes: string | null;
  created_at: string;
}

export interface OperatorAuditLog {
  id: string;
  entity_type: string;
  entity_id: string;
  action: string;
  operator_id: string;
  previous_state: Record<string, unknown>;
  new_state: Record<string, unknown>;
  notes: string | null;
  created_at: string;
}

export interface IncidentCreatePayload {
  title: string;
  latitude: number;
  longitude: number;
  verification_status?: VerificationStatus;
  severity: SeverityLevel;
  confidence: number;
  incident_status?: IncidentStatus;
  description?: string;
  investigation_notes?: string;
  operator_id?: string;
  evidence_links?: IncidentEvidenceLinkCreate[];
  supporting_evidence?: Record<string, unknown>;
  is_simulated: boolean;
}

export interface IncidentUpdatePayload {
  incident_status?: IncidentStatus;
  severity?: SeverityLevel;
  verification_status?: VerificationStatus;
  description?: string;
  investigation_notes?: string;
  operator_id?: string;
}

export interface IncidentDetail extends Incident {
  evidence_links: IncidentEvidenceLink[];
  audit_logs: OperatorAuditLog[];
  alerts: AlertItem[];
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
  target_area?: string | null;
  supporting_evidence?: Record<string, unknown>;
  created_by?: string | null;
  approval_status: string;
  approved_by: string | null;
  approved_at: string | null;
  rejected_by?: string | null;
  rejected_at?: string | null;
  rejection_reason?: string | null;
  issued_at?: string | null;
  delivery_status: string;
  created_at: string;
}

export interface AlertCreatePayload {
  incident_id: string;
  alert_level: AlertLevel;
  message: string;
  target_area?: string;
  supporting_evidence?: Record<string, unknown>;
  operator_id?: string;
}

export type AlertAuthorizeAction = 'approve' | 'reject' | 'issue_internal';

export interface AlertAuthorizePayload {
  action: AlertAuthorizeAction;
  operator_id?: string;
  notes?: string;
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

export interface CVModelInfo {
  model_name: string;
  model_version: string;
  architecture: string;
  input_size: number;
  class_names: Record<string, string>;
  calibrated_thresholds: Record<string, number>;
  checkpoint_present: boolean;
  sha256: string | null;
  notes: string | null;
}

export interface CVDetectionBox {
  label: 'fire' | 'smoke';
  confidence: number;
  bbox_xyxy: [number, number, number, number];
  bbox_norm: [number, number, number, number];
}

export interface CVImageInferenceResponse {
  model_name: string;
  model_version: string;
  inference_latency_ms: number;
  image_width: number;
  image_height: number;
  detections: CVDetectionBox[];
  confidence_note: string;
  persisted_detection_event_id: string | null;
}

export interface CVDetectResponse {
  detection_id: string | null;
  source_type: 'cv_camera';
  model_name: string;
  model_version: string;
  runtime_backend: string;
  predicted_class: 'fire' | 'smoke' | 'none';
  raw_confidence: number;
  detections: CVDetectionBox[];
  image_width: number;
  image_height: number;
  inference_duration_ms: number;
  processed_at: string;
  captured_at: string | null;
  camera_id: string | null;
  latitude: number | null;
  longitude: number | null;
  processing_status: string;
  confidence_note: string;
  persisted_detection_event_id: string | null;
}

export interface CameraDetectionRecord {
  id: string;
  detection_event_id: string | null;
  source_type: string;
  camera_id: string | null;
  latitude: number | null;
  longitude: number | null;
  captured_at: string | null;
  processed_at: string;
  model_name: string;
  model_version: string;
  runtime_backend: string;
  predicted_class: 'fire' | 'smoke' | 'none' | string;
  raw_confidence: number;
  detections_json: CVDetectionBox[];
  image_width: number;
  image_height: number;
  image_reference: string;
  inference_duration_ms: number;
  source_metadata: Record<string, unknown>;
  processing_status: string;
  is_simulated: boolean;
}

export interface CVHealthStatus {
  status: 'ready' | 'awaiting_model' | string;
  onnxruntime_available: boolean;
  configured_models_count: number;
  loaded_models_count: number;
  inference_timeout_sec: number;
  max_upload_bytes: number;
  note: string;
}

export interface CorrelationTimelineItem {
  timestamp: string;
  timestamp_source: string;
  source_type: 'firms_viirs' | 'cv_camera';
  source_id: string;
  summary: string;
  latitude: number;
  longitude: number;
}

export interface EvidenceCorrelation {
  id: string;
  satellite_observation_id: string;
  camera_detection_id: string;
  distance_km: number;
  time_delta_minutes: number;
  spatial_radius_km: number;
  temporal_window_minutes: number;
  association_score: number;
  evidence_summary: {
    safety_note?: string;
    satellite?: {
      id: string;
      satellite: string;
      latitude: number;
      longitude: number;
      frp: number;
      raw_confidence: string;
      acquired_at: string;
      within_india: boolean;
      source_file: string;
    };
    camera?: {
      id: string;
      camera_id: string | null;
      latitude: number;
      longitude: number;
      predicted_class: string;
      raw_confidence: number;
      timestamp_used: string;
      timestamp_source: string;
      model_name: string;
      model_version: string;
      is_simulated: boolean;
    };
  };
  correlation_status: string;
  created_at: string;
  safety_note: string;
}

export interface EvidenceCorrelationDetail extends EvidenceCorrelation {
  timeline: CorrelationTimelineItem[];
}

export interface CorrelationRunResponse {
  spatial_radius_km: number;
  temporal_window_minutes: number;
  camera_candidates_evaluated: number;
  skipped_missing_coordinates: number;
  new_associations: number;
  existing_associations: number;
  safety_note: string;
  correlations: EvidenceCorrelation[];
}

export interface EvidenceInvestigateResponse {
  satellite_observations: SatelliteObservation[];
  camera_detections: CameraDetectionRecord[];
  evidence_correlations: EvidenceCorrelation[];
  counts: {
    satellite_observations: number;
    camera_detections: number;
    evidence_correlations: number;
  };
  assessment_disclaimer: string;
}

export interface LiveSessionStartPayload {
  camera_id: string;
  camera_name: string;
  camera_source_type: 'webcam' | 'rtsp';
  latitude?: number;
  longitude?: number;
  sampling_fps: number;
  persist_mode: 'detections_only' | 'all_frames';
}

export interface LiveSessionRead {
  session_id: string;
  camera_id: string;
  camera_name: string;
  camera_source_type: string;
  latitude: number | null;
  longitude: number | null;
  sampling_fps: number;
  persist_mode: string;
  status: string;
  started_at: string;
  stopped_at: string | null;
  frames_processed: number;
  detections_persisted: number;
  errors_count: number;
  avg_latency_ms: number;
  last_frame_at: string | null;
  last_predicted_class: string;
  last_error: string | null;
}

export interface LiveFrameInferResponse extends CVDetectResponse {
  session_id: string | null;
  camera_name: string | null;
  camera_source_type: string;
  persisted: boolean;
  candidate_disclaimer: string;
}

export interface RTSPStatusResponse {
  opencv_available: boolean;
  active_streams: { stream_id: string; redacted_url: string; status: string }[];
  note: string;
}
