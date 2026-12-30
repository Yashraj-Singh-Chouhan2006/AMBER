import { useEffect } from 'react';
import {
  DASHBOARD_HOME_ROUTE,
  DASHBOARD_ROUTE_BY_PAGE,
  getDocumentTitle,
} from './appRoutes';
import { DashboardApp } from './DashboardApp';
import { useAppRoute } from './hooks/useAppRoute';
import { LandingPage } from './pages/LandingPage';

export function App() {
  const { route, navigate } = useAppRoute();

  useEffect(() => {
    if (route.kind === 'not-found') {
      navigate('/', { replace: true });
      return;
    }

    document.title = getDocumentTitle(route);
  }, [navigate, route]);

  if (route.kind === 'landing') {
    return (
      <LandingPage
        onLaunchDashboard={() => navigate(DASHBOARD_HOME_ROUTE)}
        onOpenDashboardPage={(page) => navigate(DASHBOARD_ROUTE_BY_PAGE[page])}
      />
    );
  }

  if (route.kind === 'dashboard') {
    return (
      <DashboardApp
        activePage={route.page}
        onNavigate={(page) => navigate(DASHBOARD_ROUTE_BY_PAGE[page])}
      />
    );
  }

  return <div aria-hidden="true" className="min-h-screen bg-canvas" />;
}

export default App;
