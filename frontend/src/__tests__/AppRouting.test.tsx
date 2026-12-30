import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { DASHBOARD_ROUTE_BY_PAGE, resolveAppRoute } from '../appRoutes';
import { amberApi } from '../services/api';
import { mockDashboardApi } from './helpers/mockDashboardApi';

vi.mock('../components/IncidentMap', () => ({
  IncidentMap: () => <div data-testid="mock-incident-map" />,
}));

describe('App routing', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('maps the dashboard home and every dashboard section to stable routes', () => {
    expect(resolveAppRoute('/')).toEqual({ kind: 'landing', path: '/' });
    expect(resolveAppRoute('/dashboard')).toEqual({
      kind: 'dashboard',
      page: 'overview',
      path: '/dashboard',
    });
    expect(resolveAppRoute('/dashboard/')).toEqual({
      kind: 'dashboard',
      page: 'overview',
      path: '/dashboard',
    });

    for (const [page, path] of Object.entries(DASHBOARD_ROUTE_BY_PAGE)) {
      expect(resolveAppRoute(path)).toEqual({
        kind: 'dashboard',
        page,
        path,
      });
    }

    expect(resolveAppRoute('/missing/page')).toEqual({
      kind: 'not-found',
      path: '/missing/page',
    });
  });

  it('renders the landing page at / without mounting dashboard data hooks', () => {
    mockDashboardApi();
    window.history.replaceState(null, '', '/');

    render(<App />);

    expect(
      screen.getByRole('heading', { level: 1, name: /See the Signal/i }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 1, name: 'Overview' })).not.toBeInTheDocument();
    expect(amberApi.getHealth).not.toHaveBeenCalled();
    expect(amberApi.getDashboardSummary).not.toHaveBeenCalled();
    expect(amberApi.getSatelliteObservations).not.toHaveBeenCalled();
  });

  it('enters /dashboard from the landing page and mounts the dashboard only then', async () => {
    mockDashboardApi();

    render(<App />);

    expect(amberApi.getHealth).not.toHaveBeenCalled();

    fireEvent.click(screen.getAllByRole('button', { name: /Launch Dashboard/i })[0]);

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'Overview' })).toBeInTheDocument();
    });
    expect(window.location.pathname).toBe('/dashboard');
    expect(document.title).toBe('Overview · AMBER');
    await waitFor(() => expect(amberApi.getHealth).toHaveBeenCalled());
  });

  it('handles direct dashboard deep links and browser popstate navigation', async () => {
    mockDashboardApi();
    window.history.replaceState(null, '', '/dashboard/overview');

    render(<App />);

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'Overview' })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Satellite Intelligence/i }));

    await waitFor(() => {
      expect(
        screen.getByRole('heading', {
          level: 1,
          name: 'Satellite Intelligence & FIRMS Ingestion',
        }),
      ).toBeInTheDocument();
    });
    expect(window.location.pathname).toBe('/dashboard/satellite');
    expect(document.title).toBe('Satellite Intelligence & FIRMS Ingestion · AMBER');

    act(() => {
      window.history.replaceState(null, '', '/dashboard/overview');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'Overview' })).toBeInTheDocument();
    });
    expect(window.location.pathname).toBe('/dashboard/overview');
    expect(document.title).toBe('Overview · AMBER');
  });

  it('redirects unknown paths to the landing page without loading dashboard data', async () => {
    mockDashboardApi();
    window.history.replaceState(null, '', '/unknown/deep-link');

    render(<App />);

    await waitFor(() => {
      expect(window.location.pathname).toBe('/');
      expect(
        screen.getByRole('heading', { level: 1, name: /See the Signal/i }),
      ).toBeInTheDocument();
    });
    expect(amberApi.getHealth).not.toHaveBeenCalled();
  });
});
