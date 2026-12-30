import { useCallback, useEffect, useState } from 'react';
import {
  CheckSquare,
  ClipboardList,
  Link2,
  RefreshCw,
  ShieldAlert,
  Square,
} from 'lucide-react';
import { amberApi } from '../services/api';
import type {
  EvidenceInvestigateResponse,
  IncidentCreatePayload,
  IncidentDetail,
  IncidentEvidenceLinkCreate,
  IncidentStatus,
  SeverityLevel,
  VerificationStatus,
} from '../types/amber';
import { formatLabel, formatUtcTimestamp } from '../utils/formatting';
import { CreateIncidentModal } from './CreateIncidentModal';
import { StatusBadge } from './StatusBadge';

interface IncidentInvestigationPanelProps {
  selectedIncidentId: string | null;
  withinIndia?: boolean;
  onCreateIncident: (payload: IncidentCreatePayload) => Promise<void>;
  onRefreshDashboard: () => void;
}

const PERMITTED_TRANSITIONS: Record<IncidentStatus, IncidentStatus[]> = {
  open: ['monitoring', 'verified', 'contained', 'closed', 'false_alarm'],
  monitoring: ['open', 'verified', 'contained', 'closed', 'false_alarm'],
  verified: ['monitoring', 'contained', 'closed', 'false_alarm'],
  contained: ['monitoring', 'verified', 'closed'],
  closed: ['open', 'monitoring'],
  false_alarm: [],
};

export function IncidentInvestigationPanel({
  selectedIncidentId,
  withinIndia,
  onCreateIncident,
  onRefreshDashboard,
}: IncidentInvestigationPanelProps) {
  const [evidence, setEvidence] = useState<EvidenceInvestigateResponse | null>(null);
  const [evidenceLoading, setEvidenceLoading] = useState(false);
  const [evidenceError, setEvidenceError] = useState<string | null>(null);
  const [selectedLinks, setSelectedLinks] = useState<IncidentEvidenceLinkCreate[]>([]);

  const [detail, setDetail] = useState<IncidentDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  const [operatorId, setOperatorId] = useState('');
  const [nextStatus, setNextStatus] = useState<IncidentStatus>('open');
  const [nextSeverity, setNextSeverity] = useState<SeverityLevel>('medium');
  const [nextVerification, setNextVerification] = useState<VerificationStatus>('unverified');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [actionErr, setActionErr] = useState<string | null>(null);

  const loadEvidence = useCallback(async () => {
    setEvidenceLoading(true);
    setEvidenceError(null);
    try {
      const data = await amberApi.investigateEvidence({
        within_india: withinIndia,
        limit: 15,
      });
      setEvidence(data);
    } catch (err) {
      setEvidenceError(err instanceof Error ? err.message : 'Failed to load investigation evidence');
    } finally {
      setEvidenceLoading(false);
    }
  }, [withinIndia]);

  const loadIncidentDetail = useCallback(async (id: string) => {
    setDetailLoading(true);
    setDetailError(null);
    try {
      const res = await amberApi.getIncidentDetail(id);
      setDetail(res);
      setNextStatus(res.incident_status);
      setNextSeverity(res.severity);
      setNextVerification(res.verification_status);
      setNotes(res.investigation_notes ?? '');
    } catch (err) {
      setDetailError(err instanceof Error ? err.message : 'Failed to load incident details');
      setDetail(null);
    } finally {
      setDetailLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadEvidence();
  }, [loadEvidence]);

  useEffect(() => {
    if (!selectedIncidentId) {
      setDetail(null);
      setDetailError(null);
      return;
    }
    void loadIncidentDetail(selectedIncidentId);
  }, [selectedIncidentId, loadIncidentDetail]);

  const toggleEvidenceSelection = (
    evidence_type: IncidentEvidenceLinkCreate['evidence_type'],
    evidence_id: string,
  ) => {
    setSelectedLinks((prev) => {
      const exists = prev.some(
        (item) => item.evidence_type === evidence_type && item.evidence_id === evidence_id,
      );
      if (exists) {
        return prev.filter(
          (item) => !(item.evidence_type === evidence_type && item.evidence_id === evidence_id),
        );
      }
      return [...prev, { evidence_type, evidence_id }];
    });
  };

  const isSelected = (
    evidence_type: IncidentEvidenceLinkCreate['evidence_type'],
    evidence_id: string,
  ) =>
    selectedLinks.some(
      (item) => item.evidence_type === evidence_type && item.evidence_id === evidence_id,
    );

  const handleUpdateIncident = async () => {
    if (!detail) return;
    setActionErr(null);
    setActionMsg(null);
    if (!operatorId.trim()) {
      setActionErr('Operator ID is required for lifecycle updates and audit attribution.');
      return;
    }
    setSaving(true);
    try {
      await amberApi.updateIncident(
        detail.id,
        {
          incident_status: nextStatus !== detail.incident_status ? nextStatus : undefined,
          severity: nextSeverity !== detail.severity ? nextSeverity : undefined,
          verification_status:
            nextVerification !== detail.verification_status ? nextVerification : undefined,
          investigation_notes: notes,
        },
        operatorId.trim(),
      );
      setActionMsg('Incident lifecycle and audit log updated.');
      await loadIncidentDetail(detail.id);
      onRefreshDashboard();
    } catch (err) {
      setActionErr(err instanceof Error ? err.message : 'Failed to update incident');
    } finally {
      setSaving(false);
    }
  };

  const handleLinkSelectedToIncident = async () => {
    if (!detail || selectedLinks.length === 0) return;
    setActionErr(null);
    setActionMsg(null);
    if (!operatorId.trim()) {
      setActionErr('Operator ID is required to link evidence to an incident.');
      return;
    }
    setSaving(true);
    try {
      for (const link of selectedLinks) {
        await amberApi.linkIncidentEvidence(detail.id, link, operatorId.trim());
      }
      setActionMsg(`Linked ${selectedLinks.length} evidence record(s) to incident.`);
      setSelectedLinks([]);
      await loadIncidentDetail(detail.id);
    } catch (err) {
      setActionErr(err instanceof Error ? err.message : 'Failed to link selected evidence');
    } finally {
      setSaving(false);
    }
  };

  const permittedNext = detail ? PERMITTED_TRANSITIONS[detail.incident_status] ?? [] : [];

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      {/* Left: Unified Evidence Investigation */}
      <section className="rounded border border-[#382B24] bg-[#181311] p-4 text-xs">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#382B24] pb-2.5">
          <div className="flex items-center gap-2">
            <ClipboardList className="h-4 w-4 text-[#C5794B]" />
            <h3 className="font-display text-sm font-semibold text-[#EDE3DA]">
              Unified Evidence Investigation
            </h3>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadEvidence()}
              disabled={evidenceLoading}
              className="inline-flex items-center gap-1 rounded border border-[#5D3827] bg-[#1F1815] px-2.5 py-1 text-[11px] text-[#B8A99D] hover:text-[#EDE3DA]"
            >
              <RefreshCw className={`h-3 w-3 ${evidenceLoading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
            <CreateIncidentModal
              onCreate={onCreateIncident}
              initialEvidenceLinks={selectedLinks}
              buttonLabel={
                selectedLinks.length > 0
                  ? `Create Incident (${selectedLinks.length} Evidence)`
                  : 'Create Reviewed Incident'
              }
            />
          </div>
        </div>

        <div className="mb-3 rounded border border-[#C5794B]/30 bg-[#2C200B]/50 px-3 py-2 text-[11px] text-[#FDBA74]">
          {evidence?.assessment_disclaimer ??
            'Satellite thermal anomalies, camera candidate detections, and spatial-temporal correlations are independent evidence sources. Raw confidence and association scores are uncalibrated heuristics, not confirmed wildfires.'}
        </div>

        {evidenceError && (
          <div className="mb-3 rounded border border-[#EF6262]/40 bg-[#331216] px-3 py-2 text-[11px] text-[#FBCACA]">
            {evidenceError}
          </div>
        )}

        <div className="space-y-3">
          {/* Satellite Observations */}
          <div className="rounded border border-[#382B24] bg-[#121110] p-2.5">
            <div className="mb-1.5 flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-[#B8A99D]">
              <span>Satellite Thermal Anomalies (VIIRS)</span>
              <span>{evidence?.counts.satellite_observations ?? 0}</span>
            </div>
            {evidence && evidence.satellite_observations.length > 0 ? (
              <div className="max-h-36 space-y-1 overflow-y-auto pr-1">
                {evidence.satellite_observations.slice(0, 6).map((obs) => {
                  const checked = isSelected('satellite_observation', obs.id);
                  return (
                    <button
                      key={obs.id}
                      type="button"
                      onClick={() => toggleEvidenceSelection('satellite_observation', obs.id)}
                      className="flex w-full items-center justify-between rounded border border-[#382B24] bg-[#101720] px-2 py-1.5 text-left hover:border-[#5D3827]"
                    >
                      <span className="flex items-center gap-1.5 text-[#EDE3DA]">
                        {checked ? (
                          <CheckSquare className="h-3.5 w-3.5 text-[#C5794B]" />
                        ) : (
                          <Square className="h-3.5 w-3.5 text-[#B8A99D]" />
                        )}
                        <span className="font-mono">
                          {obs.satellite} · {obs.latitude.toFixed(3)}, {obs.longitude.toFixed(3)} · FRP {obs.frp.toFixed(1)} MW ({obs.raw_confidence})
                        </span>
                      </span>
                      <span className="font-mono text-[10px] text-[#B8A99D]">
                        {formatUtcTimestamp(obs.acquired_at)}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="text-[11px] text-[#B8A99D]">No satellite observations available.</p>
            )}
          </div>

          {/* Camera Detections */}
          <div className="rounded border border-[#382B24] bg-[#121110] p-2.5">
            <div className="mb-1.5 flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-[#B8A99D]">
              <span>Camera Candidate Detections (YOLO11s)</span>
              <span>{evidence?.counts.camera_detections ?? 0}</span>
            </div>
            {evidence && evidence.camera_detections.length > 0 ? (
              <div className="max-h-32 space-y-1 overflow-y-auto pr-1">
                {evidence.camera_detections.slice(0, 6).map((cam) => {
                  const checked = isSelected('camera_detection', cam.id);
                  return (
                    <button
                      key={cam.id}
                      type="button"
                      onClick={() => toggleEvidenceSelection('camera_detection', cam.id)}
                      className="flex w-full items-center justify-between rounded border border-[#382B24] bg-[#101720] px-2 py-1.5 text-left hover:border-[#5D3827]"
                    >
                      <span className="flex items-center gap-1.5 text-[#EDE3DA]">
                        {checked ? (
                          <CheckSquare className="h-3.5 w-3.5 text-[#C5794B]" />
                        ) : (
                          <Square className="h-3.5 w-3.5 text-[#B8A99D]" />
                        )}
                        <span className="font-mono">
                          {cam.camera_id ?? 'camera'} · {cam.predicted_class} (raw {cam.raw_confidence.toFixed(2)})
                        </span>
                      </span>
                      <span className="font-mono text-[10px] text-[#B8A99D]">
                        {formatUtcTimestamp(cam.processed_at)}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="text-[11px] text-[#B8A99D]">No camera detections available.</p>
            )}
          </div>

          {/* Evidence Correlations */}
          <div className="rounded border border-[#382B24] bg-[#121110] p-2.5">
            <div className="mb-1.5 flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-[#B8A99D]">
              <span>Spatial-Temporal Correlations</span>
              <span>{evidence?.counts.evidence_correlations ?? 0}</span>
            </div>
            {evidence && evidence.evidence_correlations.length > 0 ? (
              <div className="max-h-32 space-y-1 overflow-y-auto pr-1">
                {evidence.evidence_correlations.slice(0, 6).map((corr) => {
                  const checked = isSelected('evidence_correlation', corr.id);
                  return (
                    <button
                      key={corr.id}
                      type="button"
                      onClick={() => toggleEvidenceSelection('evidence_correlation', corr.id)}
                      className="flex w-full items-center justify-between rounded border border-[#382B24] bg-[#101720] px-2 py-1.5 text-left hover:border-[#5D3827]"
                    >
                      <span className="flex items-center gap-1.5 text-[#EDE3DA]">
                        {checked ? (
                          <CheckSquare className="h-3.5 w-3.5 text-[#C5794B]" />
                        ) : (
                          <Square className="h-3.5 w-3.5 text-[#B8A99D]" />
                        )}
                        <span className="font-mono">
                          {corr.distance_km.toFixed(2)} km · {corr.time_delta_minutes.toFixed(0)} min · score {corr.association_score.toFixed(2)}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="text-[11px] text-[#B8A99D]">
                No spatial-temporal correlations available.
              </p>
            )}
          </div>
        </div>
      </section>

      {/* Right: Incident Lifecycle & Audit Inspector */}
      <section className="rounded border border-[#382B24] bg-[#181311] p-4 text-xs">
        <div className="mb-3 flex items-center justify-between border-b border-[#382B24] pb-2.5">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-[#C5794B]" />
            <h3 className="font-display text-sm font-semibold text-[#EDE3DA]">
              Incident Lifecycle & Audit Inspector
            </h3>
          </div>
          {detail && (
            <div className="flex items-center gap-1.5">
              <StatusBadge value={detail.severity} tone="severity" />
              <StatusBadge value={detail.incident_status} tone="status" />
            </div>
          )}
        </div>

        {!selectedIncidentId ? (
          <p className="text-[11px] leading-relaxed text-[#B8A99D]">
            Select an incident from the table or map above to review its linked evidence,
            transition its lifecycle status, record investigation notes, and inspect the
            append-only operator audit trail.
          </p>
        ) : detailLoading ? (
          <p className="text-[11px] text-[#B8A99D]">Loading incident details...</p>
        ) : detailError || !detail ? (
          <div className="rounded border border-[#EF6262]/40 bg-[#331216] px-3 py-2 text-[11px] text-[#FBCACA]">
            {detailError ?? 'Incident details unavailable.'}
          </div>
        ) : (
          <div className="space-y-3">
            <div>
              <div className="font-semibold text-[#EDE3DA]">{detail.title}</div>
              <div className="mt-0.5 font-mono text-[10px] text-[#B8A99D]">
                ID: {detail.id} · Created by: {detail.created_by ?? 'unspecified'}
              </div>
              {detail.description && (
                <p className="mt-1 text-[11px] text-[#C5D1DE]">{detail.description}</p>
              )}
            </div>

            {actionErr && (
              <div className="rounded border border-[#EF6262]/40 bg-[#331216] px-3 py-2 text-[11px] text-[#FBCACA]">
                {actionErr}
              </div>
            )}
            {actionMsg && (
              <div className="rounded border border-[#2DD4BF]/40 bg-[#0D2E2A] px-3 py-2 text-[11px] text-[#99F6E4]">
                {actionMsg}
              </div>
            )}

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <label className="flex flex-col gap-1">
                <span className="font-mono text-[10px] uppercase tracking-wider text-[#B8A99D]">
                  Operator ID (Dev Mode)
                </span>
                <input
                  value={operatorId}
                  onChange={(e) => setOperatorId(e.target.value)}
                  placeholder="e.g. op-sharma"
                  className="rounded border border-[#382B24] bg-[#121110] px-2.5 py-1.5 text-[#EDE3DA] focus:border-[#C5794B] focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-mono text-[10px] uppercase tracking-wider text-[#B8A99D]">
                  Lifecycle Status
                </span>
                <select
                  value={nextStatus}
                  onChange={(e) => setNextStatus(e.target.value as IncidentStatus)}
                  className="rounded border border-[#382B24] bg-[#121110] px-2.5 py-1.5 text-[#EDE3DA] focus:border-[#C5794B] focus:outline-none"
                >
                  <option value={detail.incident_status}>
                    {formatLabel(detail.incident_status)} (Current)
                  </option>
                  {permittedNext.map((st) => (
                    <option key={st} value={st}>
                      {formatLabel(st)}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-mono text-[10px] uppercase tracking-wider text-[#B8A99D]">
                  Severity
                </span>
                <select
                  value={nextSeverity}
                  onChange={(e) => setNextSeverity(e.target.value as SeverityLevel)}
                  className="rounded border border-[#382B24] bg-[#121110] px-2.5 py-1.5 text-[#EDE3DA] focus:border-[#C5794B] focus:outline-none"
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="critical">Critical</option>
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-mono text-[10px] uppercase tracking-wider text-[#B8A99D]">
                  Verification
                </span>
                <select
                  value={nextVerification}
                  onChange={(e) => setNextVerification(e.target.value as VerificationStatus)}
                  className="rounded border border-[#382B24] bg-[#121110] px-2.5 py-1.5 text-[#EDE3DA] focus:border-[#C5794B] focus:outline-none"
                >
                  <option value="unverified">Unverified</option>
                  <option value="pending">Pending</option>
                  <option value="verified">Verified</option>
                  <option value="disputed">Disputed</option>
                </select>
              </label>
            </div>

            <label className="flex flex-col gap-1">
              <span className="font-mono text-[10px] uppercase tracking-wider text-[#B8A99D]">
                Investigation Notes
              </span>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Document evidence assessment and operator rationale..."
                className="rounded border border-[#382B24] bg-[#121110] px-2.5 py-1.5 text-[#EDE3DA] focus:border-[#C5794B] focus:outline-none"
              />
            </label>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleUpdateIncident()}
                className="rounded bg-[#C5794B] px-3 py-1.5 font-semibold text-[#121110] hover:bg-[#FDBA74] disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save Operator Update'}
              </button>
              {selectedLinks.length > 0 && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleLinkSelectedToIncident()}
                  className="inline-flex items-center gap-1 rounded border border-[#5D3827] bg-[#1F1815] px-3 py-1.5 text-[#EDE3DA] hover:border-[#C5794B]"
                >
                  <Link2 className="h-3.5 w-3.5 text-[#C5794B]" />
                  <span>Link {selectedLinks.length} Selected Evidence</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2">
              <div className="rounded border border-[#382B24] bg-[#121110] p-2.5">
                <div className="mb-1.5 font-mono text-[10px] uppercase tracking-wider text-[#B8A99D]">
                  Linked Evidence ({detail.evidence_links.length})
                </div>
                {detail.evidence_links.length === 0 ? (
                  <p className="text-[11px] text-[#B8A99D]">No linked evidence yet.</p>
                ) : (
                  <ul className="max-h-28 space-y-1 overflow-y-auto font-mono text-[10px] text-[#C5D1DE]">
                    {detail.evidence_links.map((link) => (
                      <li key={link.id}>
                        {formatLabel(link.evidence_type)} · {link.evidence_id.slice(0, 8)}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="rounded border border-[#382B24] bg-[#121110] p-2.5">
                <div className="mb-1.5 font-mono text-[10px] uppercase tracking-wider text-[#B8A99D]">
                  Audit Trail ({detail.audit_logs.length})
                </div>
                {detail.audit_logs.length === 0 ? (
                  <p className="text-[11px] text-[#B8A99D]">No audit entries yet.</p>
                ) : (
                  <ul className="max-h-28 space-y-1 overflow-y-auto font-mono text-[10px] text-[#C5D1DE]">
                    {detail.audit_logs.map((log) => (
                      <li key={log.id}>
                        {formatLabel(log.action)} by {log.operator_id} ·{' '}
                        {formatUtcTimestamp(log.created_at)}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
