import type { NavPage } from './components/Sidebar';

export const DASHBOARD_HOME_ROUTE = '/dashboard';

export const DASHBOARD_ROUTE_BY_PAGE: Record<NavPage, string> = {
  overview: '/dashboard/overview',
  monitoring: '/dashboard/monitoring',
  satellite: '/dashboard/satellite',
  detections: '/dashboard/detections',
  alerts: '/dashboard/alerts',
  cv: '/dashboard/cv',
  live: '/dashboard/live',
  correlation: '/dashboard/correlation',
};

const NAV_PAGE_BY_DASHBOARD_PATH: Record<string, NavPage> = {
  '/dashboard/overview': 'overview',
  '/dashboard/monitoring': 'monitoring',
  '/dashboard/satellite': 'satellite',
  '/dashboard/detections': 'detections',
  '/dashboard/alerts': 'alerts',
  '/dashboard/cv': 'cv',
  '/dashboard/live': 'live',
  '/dashboard/correlation': 'correlation',
};

const NAV_PAGE_TITLES: Record<NavPage, string> = {
  overview: 'Overview',
  monitoring: 'Incident Monitoring & Geospatial Map',
  satellite: 'Satellite Intelligence & FIRMS Ingestion',
  detections: 'Detection Events',
  alerts: 'Alerts & Response',
  cv: 'Computer Vision Detection',
  live: 'Live Camera Monitoring',
  correlation: 'Satellite–Camera Evidence Correlation',
};

export type AppRoute =
  | { kind: 'landing'; path: '/about' }
  | { kind: 'dashboard'; page: NavPage; path: string }
  | { kind: 'not-found'; path: string };

export function normalizePathname(pathname: string): string {
  if (!pathname) return '/';
  const withLeadingSlash = pathname.startsWith('/') ? pathname : `/${pathname}`;
  if (withLeadingSlash.length === 1) return withLeadingSlash;
  return withLeadingSlash.replace(/\/+$/, '');
}

export function resolveAppRoute(pathname: string): AppRoute {
  const path = normalizePathname(pathname);

  if (path === '/' || path === DASHBOARD_HOME_ROUTE) {
    return { kind: 'dashboard', page: 'overview', path };
  }

  if (path === '/about') {
    return { kind: 'landing', path: '/about' };
  }

  const page = NAV_PAGE_BY_DASHBOARD_PATH[path];
  if (page) {
    return { kind: 'dashboard', page, path };
  }

  return { kind: 'not-found', path };
}

export function getDocumentTitle(route: AppRoute): string {
  if (route.kind === 'landing') {
    return 'AMBER — Geospatial Fire Intelligence';
  }

  if (route.kind === 'dashboard') {
    return `${NAV_PAGE_TITLES[route.page]} · AMBER`;
  }

  return 'Page not found · AMBER';
}
