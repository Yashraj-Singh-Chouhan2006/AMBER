import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SatelliteLimitNotice } from '../components/SatelliteLimitNotice';
import { SatelliteObservationInspector } from '../components/SatelliteObservationInspector';

describe('SatelliteLimitNotice', () => {
  it('communicates the 500-record display limit and truncation when more observations exist', () => {
    render(
      <SatelliteLimitNotice
        displayedCount={500}
        filters={{ withinIndia: true, date: '', confidence: '' }}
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
      />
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
      />
    );

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('Failed to load observation details');
    expect(alert).toHaveTextContent("SatelliteObservation 'bad-id' was not found.");
  });
});
