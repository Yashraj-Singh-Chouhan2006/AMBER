import { useState } from 'react';
import type { NavPage } from './components/Sidebar';
import { useAmberDashboard } from './hooks/useAmberDashboard';
import { DashboardLayout } from './layouts/DashboardLayout';
import { IncidentMonitoringPage } from './pages/IncidentMonitoringPage';
import { OverviewPage } from './pages/OverviewPage';
import { CVDetectionPage } from './pages/CVDetectionPage';
import { CorrelationPage } from './pages/CorrelationPage';

export function App() {
  const [activePage, setActivePage] = useState<NavPage>('overview');
  const {
    health,
    summary,
    incidents,
    detections,
    cameraDetections,
    alerts,
    satelliteObservations,
    satelliteStats,
    selectedObservation,
    detailLoading,
    detailError,
    satelliteFilters,
    setSatelliteFilters,
    selectObservation,
    loading,
    error,
    refresh,
    createIncident,
  } = useAmberDashboard();

  return (
    <DashboardLayout
      activePage={activePage}
      onNavigate={setActivePage}
      health={health}
      onRefresh={() => void refresh()}
      loading={loading}
      error={error}
    >
      {activePage === 'overview' ? (
        <OverviewPage
          summary={summary}
          incidents={incidents}
          detections={detections}
          cameraDetections={cameraDetections}
          alerts={alerts}
          satelliteObservations={satelliteObservations}
          satelliteStats={satelliteStats}
          satelliteFilters={satelliteFilters}
          loading={loading}
        />
      ) : activePage === 'monitoring' ? (
        <IncidentMonitoringPage
          incidents={incidents}
          detections={detections}
          cameraDetections={cameraDetections}
          satelliteObservations={satelliteObservations}
          satelliteStats={satelliteStats}
          selectedObservation={selectedObservation}
          detailLoading={detailLoading}
          detailError={detailError}
          satelliteFilters={satelliteFilters}
          onChangeSatelliteFilters={setSatelliteFilters}
          onSelectObservation={selectObservation}
          onCreateIncident={createIncident}
        />
      ) : activePage === 'cv' ? (
        <CVDetectionPage
          cameraDetections={cameraDetections}
          onRefreshDashboard={() => void refresh()}
        />
      ) : (
        <CorrelationPage />
      )}
    </DashboardLayout>
  );
}

export default App;
