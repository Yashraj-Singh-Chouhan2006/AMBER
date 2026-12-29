import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { IncidentInvestigationPanel } from '../components/IncidentInvestigationPanel';
import { AlertsResponsePage } from '../pages/AlertsResponsePage';
import { amberApi } from '../services/api';

describe('Phase 4 Incident Intelligence & Alert Authorization', () => {
  it('renders unified evidence investigation and performs lifecycle transition with audit trail', async () => {
    const invSpy = vi.spyOn(amberApi, 'investigateEvidence').mockResolvedValue({
      satellite_observations: [
        {
          id: 'sat-1',
          observation_hash: 'hash-1',
          ingestion_run_id: 'run-1',
          detection_event_id: 'det-1',
          satellite: 'N21',
          latitude: 22.7196,
          longitude: 75.8577,
          bright_ti4: 340.5,
          bright_ti5: 292.0,
          frp: 18.4,
          raw_confidence: 'nominal',
          acquired_at: '2026-12-27T07:20:00Z',
          daynight: 'D',
          scan: 0.4,
          track: 0.4,
          version: '2.0NRT',
          within_india: true,
          source_file: 'firms_api:VIIRS_NOAA21_NRT',
          processing_status: 'ingested',
          ingested_at: '2026-12-27T07:25:00Z',
        },
      ],
      camera_detections: [],
      evidence_correlations: [],
      counts: {
        satellite_observations: 1,
        camera_detections: 0,
        evidence_correlations: 0,
      },
      assessment_disclaimer:
        'Satellite thermal anomalies, camera candidate detections, and spatial-temporal correlations are independent evidence sources. Raw confidence is uncalibrated.',
    });

    const detailSpy = vi.spyOn(amberApi, 'getIncidentDetail').mockResolvedValue({
      id: 'inc-1',
      title: 'Indore VIIRS Investigation',
      latitude: 22.7196,
      longitude: 75.8577,
      first_detected_at: '2026-12-27T07:30:00Z',
      last_updated_at: '2026-12-27T07:30:00Z',
      verification_status: 'unverified',
      severity: 'medium',
      confidence: 0.6,
      incident_status: 'open',
      description: 'Reviewing VIIRS hotspot',
      created_by: 'op-sharma',
      investigation_notes: null,
      supporting_evidence: {},
      is_simulated: false,
      evidence_links: [
        {
          id: 'link-1',
          incident_id: 'inc-1',
          evidence_type: 'satellite_observation',
          evidence_id: 'sat-1',
          linked_by: 'op-sharma',
          notes: null,
          created_at: '2026-12-27T07:30:00Z',
        },
      ],
      audit_logs: [
        {
          id: 'aud-1',
          entity_type: 'incident',
          entity_id: 'inc-1',
          action: 'incident_created',
          operator_id: 'op-sharma',
          previous_state: {},
          new_state: { incident_status: 'open' },
          notes: null,
          created_at: '2026-12-27T07:30:00Z',
        },
      ],
      alerts: [],
    });

    const updateSpy = vi.spyOn(amberApi, 'updateIncident').mockResolvedValue({
      id: 'inc-1',
      title: 'Indore VIIRS Investigation',
      latitude: 22.7196,
      longitude: 75.8577,
      first_detected_at: '2026-12-27T07:30:00Z',
      last_updated_at: '2026-12-27T07:35:00Z',
      verification_status: 'unverified',
      severity: 'medium',
      confidence: 0.6,
      incident_status: 'monitoring',
      supporting_evidence: {},
      is_simulated: false,
    });

    render(
      <IncidentInvestigationPanel
        selectedIncidentId="inc-1"
        withinIndia={true}
        onCreateIncident={vi.fn()}
        onRefreshDashboard={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText('Indore VIIRS Investigation')).toBeInTheDocument();
    });

    expect(screen.getByText(/Raw confidence is uncalibrated/i)).toBeInTheDocument();
    expect(screen.getByText(/Linked Evidence \(1\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Audit Trail \(1\)/i)).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText('e.g. op-sharma'), {
      target: { value: 'op-verma' },
    });
    fireEvent.change(screen.getByLabelText('Lifecycle Status'), {
      target: { value: 'monitoring' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save Operator Update/i }));

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(
        'inc-1',
        expect.objectContaining({ incident_status: 'monitoring' }),
        'op-verma',
      );
    });

    invSpy.mockRestore();
    detailSpy.mockRestore();
    updateSpy.mockRestore();
  });

  it('authorizes a pending alert from the inspector and displays audit trail', async () => {
    const getAlertsSpy = vi.spyOn(amberApi, 'getAlerts').mockResolvedValue([
      {
        id: 'alert-101',
        incident_id: 'inc-1',
        alert_level: 'level_2_verified',
        message: 'Provisional alert awaiting supervisor authorization.',
        approval_status: 'pending_approval',
        approved_by: null,
        approved_at: null,
        delivery_status: 'not_sent',
        created_at: '2026-12-27T08:00:00Z',
      },
    ]);
    const auditSpy = vi.spyOn(amberApi, 'getAlertAudit').mockResolvedValue([
      {
        id: 'aud-a1',
        entity_type: 'alert',
        entity_id: 'alert-101',
        action: 'alert_created',
        operator_id: 'op-sharma',
        previous_state: {},
        new_state: { approval_status: 'pending_approval' },
        notes: null,
        created_at: '2026-12-27T08:00:00Z',
      },
    ]);
    const authSpy = vi.spyOn(amberApi, 'authorizeAlert').mockResolvedValue({
      id: 'alert-101',
      incident_id: 'inc-1',
      alert_level: 'level_2_verified',
      message: 'Provisional alert awaiting supervisor authorization.',
      approval_status: 'approved',
      approved_by: 'op-supervisor',
      approved_at: '2026-12-27T08:05:00Z',
      delivery_status: 'not_sent',
      created_at: '2026-12-27T08:00:00Z',
    });

    render(<AlertsResponsePage />);

    await waitFor(() => {
      expect(
        screen.getByText('Provisional alert awaiting supervisor authorization.'),
      ).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('Provisional alert awaiting supervisor authorization.'));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Authorize Approval/i })).toBeInTheDocument();
    });

    fireEvent.change(screen.getByPlaceholderText('Operator ID (e.g. op-supervisor)'), {
      target: { value: 'op-supervisor' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Authorize Approval/i }));

    await waitFor(() => {
      expect(authSpy).toHaveBeenCalledWith(
        'alert-101',
        expect.objectContaining({ action: 'approve', operator_id: 'op-supervisor' }),
        'op-supervisor',
      );
    });

    getAlertsSpy.mockRestore();
    auditSpy.mockRestore();
    authSpy.mockRestore();
  });
});
