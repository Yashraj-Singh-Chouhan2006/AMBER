import { useState } from 'react';
import type { NavPage } from './components/Sidebar';
import { useAmberDashboard } from './hooks/useAmberDashboard';
import { DashboardLayout } from './layouts/DashboardLayout';
import { AlertsResponsePage } from './pages/AlertsResponsePage';
import { ComputerVisionPage } from './pages/ComputerVisionPage';
import { DetectionEventsPage } from './pages/DetectionEventsPage';
import { IncidentMonitoringPage } from './pages/IncidentMonitoringPage';
import { OverviewPage } from './pages/OverviewPage';
import { SatelliteIntelligencePage } from './pages/SatelliteIntelligencePage';

export function App() {
  const [activePage, setActivePage] = useState<NavPage>('overview');
  const {
    health,
    summary,
    incidents,
    detections,
    alerts,
    satelliteObservations,
    satelliteStats,
    selectedObservation,
    detailLoading,
    detailError,
    satelliteFilters,
    partialErrors,
    setSatelliteFilters,
    selectObservation,
    loading,
    error,
    refresh,
    createIncident,
  } = useAmberDashboard();

  function renderActivePage() {
    switch (activePage) {
      case 'overview':
        return (
          <OverviewPage
            summary={summary}
            incidents={incidents}
            detections={detections}
            alerts={alerts}
            satelliteObservations={satelliteObservations}
            satelliteStats={satelliteStats}
            selectedObservation={selectedObservation}
            detailLoading={detailLoading}
            detailError={detailError}
            satelliteFilters={satelliteFilters}
            partialErrors={partialErrors}
            loading={loading}
            onSelectObservation={selectObservation}
            onRetry={() => void refresh()}
          />
        );
      case 'monitoring':
        return (
          <IncidentMonitoringPage
            incidents={incidents}
            detections={detections}
            satelliteObservations={satelliteObservations}
            satelliteStats={satelliteStats}
            selectedObservation={selectedObservation}
            detailLoading={detailLoading}
            detailError={detailError}
            satelliteFilters={satelliteFilters}
            partialErrors={partialErrors}
            onChangeSatelliteFilters={setSatelliteFilters}
            onSelectObservation={selectObservation}
            onCreateIncident={createIncident}
            onRetry={() => void refresh()}
          />
        );
      case 'satellite':
        return (
          <SatelliteIntelligencePage
            satelliteStats={satelliteStats}
            satelliteObservations={satelliteObservations}
            selectedObservation={selectedObservation}
            detailLoading={detailLoading}
            detailError={detailError}
            partialErrors={partialErrors}
            loading={loading}
            onSelectObservation={selectObservation}
            onRefreshDashboard={refresh}
          />
        );
      case 'detections':
        return <DetectionEventsPage />;
      case 'alerts':
        return <AlertsResponsePage />;
      case 'cv':
        return <ComputerVisionPage />;
    }
  }

  return (
    <DashboardLayout
      activePage={activePage}
      onNavigate={setActivePage}
      health={health}
      onRefresh={() => void refresh()}
      loading={loading}
      error={error}
    >
      {renderActivePage()}
    </DashboardLayout>
  );
}

export default App;
