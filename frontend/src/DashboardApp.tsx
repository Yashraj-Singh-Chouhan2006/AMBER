import type { NavPage } from './components/Sidebar';
import { useAmberDashboard } from './hooks/useAmberDashboard';
import { DashboardLayout } from './layouts/DashboardLayout';
import { AlertsResponsePage } from './pages/AlertsResponsePage';
import { CVDetectionPage } from './pages/CVDetectionPage';
import { CorrelationPage } from './pages/CorrelationPage';
import { DetectionEventsPage } from './pages/DetectionEventsPage';
import { IncidentMonitoringPage } from './pages/IncidentMonitoringPage';
import { LiveMonitoringPage } from './pages/LiveMonitoringPage';
import { OverviewPage } from './pages/OverviewPage';
import { SatelliteIntelligencePage } from './pages/SatelliteIntelligencePage';

interface DashboardAppProps {
  activePage: NavPage;
  onNavigate: (page: NavPage) => void;
}

export function DashboardApp({ activePage, onNavigate }: DashboardAppProps) {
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
            cameraDetections={cameraDetections}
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
            cameraDetections={cameraDetections}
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
        return (
          <CVDetectionPage
            cameraDetections={cameraDetections}
            onRefreshDashboard={() => void refresh()}
          />
        );
      case 'live':
        return <LiveMonitoringPage onRefreshDashboard={() => void refresh()} />;
      case 'correlation':
        return <CorrelationPage />;
    }
  }

  return (
    <DashboardLayout
      activePage={activePage}
      onNavigate={onNavigate}
      health={health}
      onRefresh={() => void refresh()}
      loading={loading}
      error={error}
    >
      {renderActivePage()}
    </DashboardLayout>
  );
}
