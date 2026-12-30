import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { IoTTelemetry } from '../components/IoTTelemetry';

function snapshot(state: string, readings: number[]) {
  return Response.json({
    state, count: readings.length, topic: 'amber/simulated/sensors/SIM1/telemetry',
    samples: readings.map((value, i) => ({
      timestamp: '2026-12-25T18:30:0' + i + 'Z', device_id: 'SIM1',
      is_simulated: true, measurements: { humidity_percent: value },
    })),
  });
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('Synthetic IoT overview', () => {
  it('updates partial readings, flags stale data and cancels polling on unmount', async () => {
    vi.useFakeTimers();
    const request = vi.fn()
      .mockResolvedValueOnce(snapshot('live', [0]))
      .mockResolvedValueOnce(snapshot('live', [0, 52]))
      .mockResolvedValueOnce(snapshot('stale', [0, 52]));
    vi.stubGlobal('fetch', request);
    const view = render(<IoTTelemetry />);
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(screen.getByText('SYNTHETIC')).toBeVisible();
    expect(screen.getByText('0')).toBeVisible();
    expect(screen.queryByText('Temperature')).toBeNull();
    await act(() => vi.advanceTimersByTimeAsync(1000));
    expect(screen.getByText('52')).toBeVisible();
    expect(screen.getByLabelText('Humidity trend')).toBeVisible();
    await act(() => vi.advanceTimersByTimeAsync(1000));
    expect(screen.getByRole('status')).toHaveTextContent('STALE');
    view.unmount();
    await act(() => vi.advanceTimersByTimeAsync(2000));
    expect(request).toHaveBeenCalledTimes(3);
  });

  it('recovers from a bridge outage without refreshing the page', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', vi.fn().mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(snapshot('live', [40])));
    render(<IoTTelemetry />);
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(screen.getByRole('status')).toHaveTextContent('DISCONNECTED');
    await act(() => vi.advanceTimersByTimeAsync(1000));
    expect(screen.getByRole('status')).toHaveTextContent('LIVE');
  });
});
