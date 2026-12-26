import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AlertsResponsePage } from '../pages/AlertsResponsePage';
import { amberApi } from '../services/api';

const sampleAlerts = [
  {
    id: 'alert-1',
    incident_id: 'inc-abcdef12',
    alert_level: 'level_2_verified' as const,
    message: 'Verified thermal cluster near Hazira industrial zone. Operator review requested.',
    approval_status: 'pending_approval',
    approved_by: null,
    approved_at: null,
    delivery_status: 'not_sent',
    created_at: '2026-11-07T06:25:00Z',
  },
  {
    id: 'alert-2',
    incident_id: 'inc-98765432',
    alert_level: 'level_1_watch' as const,
    message: 'Watch advisory issued for central forest sector.',
    approval_status: 'approved',
    approved_by: 'operator-1',
    approved_at: '2026-11-07T07:10:00Z',
    delivery_status: 'sent',
    created_at: '2026-11-07T07:00:00Z',
  },
];

describe('AlertsResponsePage', () => {
  it('fetches alerts from GET /alerts, filters client-side, inspects detail, and shows human approval policy without fake action buttons', async () => {
    const spy = vi.spyOn(amberApi, 'getAlerts').mockResolvedValue(sampleAlerts);

    render(<AlertsResponsePage />);

    await waitFor(() => {
      expect(screen.getByText('Alert Queue')).toBeInTheDocument();
    });

    expect(spy).toHaveBeenCalledWith({ limit: 50, offset: 0 });
    expect(
      screen.getByText(/Public emergency alerts require human\/operator approval before dispatch/i),
    ).toBeInTheDocument();

    // Ensure no fake approval/dispatch buttons exist
    expect(screen.queryByRole('button', { name: /Approve/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Dispatch/i })).not.toBeInTheDocument();

    // Click row to open inspector
    fireEvent.click(
      screen.getByText(
        'Verified thermal cluster near Hazira industrial zone. Operator review requested.',
      ),
    );
    expect(screen.getByText('Alert Detail Inspector')).toBeInTheDocument();
    expect(screen.getByText('inc-abcdef12')).toBeInTheDocument();

    // Close inspector then client-side filter by approval status
    fireEvent.click(screen.getByLabelText('Close alert inspector'));
    fireEvent.change(screen.getByLabelText('Approval Status'), {
      target: { value: 'approved' },
    });
    expect(screen.getByText('Watch advisory issued for central forest sector.')).toBeInTheDocument();
    expect(
      screen.queryByText(
        'Verified thermal cluster near Hazira industrial zone. Operator review requested.',
      ),
    ).not.toBeInTheDocument();

    spy.mockRestore();
  });

  it('displays error banner and retry recovers to empty state', async () => {
    const spy = vi
      .spyOn(amberApi, 'getAlerts')
      .mockRejectedValueOnce(new Error('Alerts service timeout'))
      .mockResolvedValueOnce([]);

    render(<AlertsResponsePage />);

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Alerts service timeout');
    });

    fireEvent.click(screen.getByRole('button', { name: /Retry/i }));

    await waitFor(() => {
      expect(screen.getByText('No alerts found')).toBeInTheDocument();
    });

    spy.mockRestore();
  });

  it('renders summary, filters, empty queue, and inspector when GET /alerts returns zero alerts', async () => {
    const spy = vi.spyOn(amberApi, 'getAlerts').mockResolvedValue([]);

    render(<AlertsResponsePage />);

    await waitFor(() => {
      expect(screen.getByText('No alerts found')).toBeInTheDocument();
    });

    expect(screen.getByText('Matching Alerts')).toBeInTheDocument();
    expect(screen.getByLabelText('Alert Level')).toBeInTheDocument();
    expect(screen.getByLabelText('Approval Status')).toBeInTheDocument();
    expect(screen.getByLabelText('Delivery Status')).toBeInTheDocument();
    expect(screen.getByText('Alert Detail Inspector')).toBeInTheDocument();

    spy.mockRestore();
  });
});
