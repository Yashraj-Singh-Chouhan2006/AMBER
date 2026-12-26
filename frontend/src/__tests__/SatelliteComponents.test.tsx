import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ErrorBanner } from '../components/Primitives';
import { SatelliteLimitNotice } from '../components/SatelliteLimitNotice';
import { SatelliteObservationInspector } from '../components/SatelliteObservationInspector';

describe('SatelliteLimitNotice', () => {
  it('communicates the configured display limit and truncation when more observations exist', () => {
    render(
      <SatelliteLimitNotice
        displayedCount={500}
        filters={{
          withinIndia: true,
          date: '',
          confidence: '',
          minFrp: '',
          limit: 500,
          regionPreset: 'all_india',
        }}
        stats={{
          total_observations: 4250,
          india_observations: 3258,
          outside_india_observations: 992,
          linked_detection_events: 3258,
          avg_frp_mw: 5.227,
          max_frp_mw: 170.63,
          confidence_breakdown: { low: 896, nominal: 3346, high: 8 },
          recent_ingestion_runs: [],
        }}
      />,
    );

    const notice = screen.getByTestId('satellite-limit-notice');
    expect(notice).toHaveTextContent('Displaying 500 of 3258 satellite observations');
    expect(notice).toHaveTextContent('max 500 per map view');
    expect(notice).toHaveTextContent('Results truncated at 500 records');
  });
});

describe('SatelliteObservationInspector', () => {
  it('displays an accessible error state when observation detail fetch fails', () => {
    const onClose = vi.fn();
    render(
      <SatelliteObservationInspector
        observation={null}
        loading={false}
        error="SatelliteObservation 'bad-id' was not found."
        onClose={onClose}
      />,
    );

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('Failed to load observation details');
    expect(alert).toHaveTextContent("SatelliteObservation 'bad-id' was not found.");
  });

  it('renders telemetry, raw FIRMS record toggle, and revision history', () => {
    const onClose = vi.fn();
    render(
      <SatelliteObservationInspector
        observation={{
          id: 'obs-1',
          observation_hash: 'abc123def456',
          ingestion_run_id: 'run-1',
          detection_event_id: 'det-1',
          satellite: 'N21',
          latitude: 22.7196,
          longitude: 75.8577,
          bright_ti4: 341.78,
          bright_ti5: 296.73,
          frp: 45.76,
          raw_confidence: 'high',
          acquired_at: '2026-11-07T06:18:00Z',
          daynight: 'D',
          scan: 0.4,
          track: 0.38,
          version: '2.0NRT',
          within_india: true,
          source_file: 'J2_VIIRS_C2_South_Asia_VJ214IMGTDL_NRT_2026311.txt',
          processing_status: 'linked',
          ingested_at: '2026-11-07T06:20:00Z',
          raw_record: { satellite: 'N21', frp: 45.76, confidence: 'h' },
          revisions: [
            {
              id: 'rev-1',
              observation_id: 'obs-1',
              ingestion_run_id: 'run-1',
              revision_number: 1,
              version: '2.0NRT',
              bright_ti4: 341.78,
              bright_ti5: 296.73,
              frp: 45.76,
              raw_confidence: 'high',
              source_file: 'J2_VIIRS_C2_South_Asia_VJ214IMGTDL_NRT_2026311.txt',
              raw_record: { satellite: 'N21' },
              recorded_at: '2026-11-07T06:20:00Z',
            },
          ],
        }}
        loading={false}
        error={null}
        onClose={onClose}
      />,
    );

    expect(screen.getAllByText(/45\.76 MW/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/341\.78 K \/ 296\.73 K/)).toBeInTheDocument();
    expect(screen.getByText(/Revision History \(1\)/)).toBeInTheDocument();

    fireEvent.click(screen.getByText('Raw FIRMS Record'));
    expect(screen.getByText(/"confidence": "h"/)).toBeInTheDocument();
  });
});

describe('ErrorBanner', () => {
  it('invokes retry callback when Retry is clicked', () => {
    const onRetry = vi.fn();
    render(<ErrorBanner title="Partial Failure" message="Stats timed out" onRetry={onRetry} />);
    fireEvent.click(screen.getByRole('button', { name: /Retry/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
