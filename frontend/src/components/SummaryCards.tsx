import { Activity, AlertTriangle, Bell, Radio } from 'lucide-react';
import type { DashboardSummary } from '../types/amber';

interface SummaryCardsProps {
  summary: DashboardSummary | null;
}

export function SummaryCards({ summary }: SummaryCardsProps) {
  const highCritical = summary
    ? (summary.severity_breakdown.high ?? 0) + (summary.severity_breakdown.critical ?? 0)
    : 0;

  const cards = [
    {
      label: 'Active Incidents',
      value: summary ? summary.active_incidents.toLocaleString() : '—',
      subtext: summary
        ? `${summary.total_incidents.toLocaleString()} total (${summary.simulated_incidents} simulated)`
        : 'Unavailable',
      icon: AlertTriangle,
      accent: 'text-[#C5794B]',
    },
    {
      label: 'Detection Activity',
      value: summary ? summary.total_detections.toLocaleString() : '—',
      subtext: summary
        ? `${(summary.source_breakdown.firms_viirs ?? 0).toLocaleString()} satellite · ${summary.source_breakdown.cv_camera ?? 0} camera`
        : 'Unavailable',
      icon: Radio,
      accent: 'text-[#E29B6F]',
    },
    {
      label: 'Pending Alerts',
      value: summary ? summary.pending_alerts.toLocaleString() : '—',
      subtext: summary
        ? `${summary.total_alerts.toLocaleString()} total awaiting review`
        : 'Unavailable',
      icon: Bell,
      accent: 'text-[#F59E0B]',
    },
    {
      label: 'High / Critical',
      value: summary ? highCritical.toLocaleString() : '—',
      subtext: summary
        ? `${summary.severity_breakdown.critical ?? 0} critical · ${summary.severity_breakdown.high ?? 0} high`
        : 'Unavailable',
      icon: Activity,
      accent: 'text-crimson',
    },
  ];

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <div
            key={card.label}
            className="amber-panel amber-panel-interactive flex flex-col justify-between p-4"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#B8A99D]">{card.label}</span>
              <Icon aria-hidden="true" className={`h-4 w-4 ${card.accent}`} />
            </div>
            <div className="font-display mt-2.5 text-2xl font-semibold tracking-[-0.02em] text-[#EDE3DA] tabular-nums">
              {card.value}
            </div>
            <div className="mt-1 text-xs text-[#847469] tabular-nums">
              {card.subtext}
            </div>
          </div>
        );
      })}
    </div>
  );
}
