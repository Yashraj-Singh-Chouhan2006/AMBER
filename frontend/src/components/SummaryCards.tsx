import { Activity, AlertTriangle, Bell, Radio } from 'lucide-react';
import type { DashboardSummary } from '../types/amber';

interface SummaryCardsProps {
  summary: DashboardSummary | null;
}

export function SummaryCards({ summary }: SummaryCardsProps) {
  const cards = [
    {
      label: 'Active Incidents',
      value: summary ? String(summary.active_incidents) : '—',
      subtext: summary
        ? `${summary.total_incidents} total (${summary.simulated_incidents} simulated)`
        : 'Data unavailable',
      icon: AlertTriangle,
      accent: 'text-amber-400',
    },
    {
      label: 'Detection Events',
      value: summary ? String(summary.total_detections) : '—',
      subtext: summary
        ? `FIRMS: ${summary.source_breakdown.firms_viirs ?? 0} · CV: ${summary.source_breakdown.cv_camera ?? 0} · IoT: ${summary.source_breakdown.iot_sensor ?? 0}`
        : 'Data unavailable',
      icon: Radio,
      accent: 'text-sky-400',
    },
    {
      label: 'Pending Alerts',
      value: summary ? String(summary.pending_alerts) : '—',
      subtext: summary ? `${summary.total_alerts} total alert records` : 'Data unavailable',
      icon: Bell,
      accent: 'text-orange-400',
    },
    {
      label: 'High / Critical',
      value: summary
        ? String(
            (summary.severity_breakdown.high ?? 0) +
              (summary.severity_breakdown.critical ?? 0)
          )
        : '—',
      subtext: summary
        ? `Critical: ${summary.severity_breakdown.critical ?? 0} · High: ${summary.severity_breakdown.high ?? 0}`
        : 'Data unavailable',
      icon: Activity,
      accent: 'text-rose-400',
    },
  ];

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <div
            key={card.label}
            className="rounded-lg border border-slate-800 bg-slate-900/80 p-4"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
                {card.label}
              </span>
              <Icon className={`h-4 w-4 ${card.accent}`} />
            </div>
            <div className="mt-2 text-2xl font-semibold text-slate-100">{card.value}</div>
            <div className="mt-1 text-xs text-slate-400">{card.subtext}</div>
          </div>
        );
      })}
    </div>
  );
}
