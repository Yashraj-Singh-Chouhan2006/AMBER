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
        ? `${summary.total_incidents.toLocaleString()} total · ${summary.simulated_incidents} simulated`
        : 'Data unavailable',
      icon: AlertTriangle,
      iconColor: 'text-[#E7A93B]',
    },
    {
      label: 'Detection Activity',
      value: summary ? summary.total_detections.toLocaleString() : '—',
      subtext: summary
        ? `VIIRS ${(summary.source_breakdown.firms_viirs ?? 0).toLocaleString()} · CV ${summary.source_breakdown.cv_camera ?? 0} · IoT ${summary.source_breakdown.iot_sensor ?? 0}`
        : 'Data unavailable',
      icon: Radio,
      iconColor: 'text-[#65A8E8]',
    },
    {
      label: 'Pending Alerts',
      value: summary ? summary.pending_alerts.toLocaleString() : '—',
      subtext: summary
        ? `${summary.total_alerts.toLocaleString()} total · Operator review`
        : 'Data unavailable',
      icon: Bell,
      iconColor: 'text-[#E7A93B]',
    },
    {
      label: 'High / Critical',
      value: summary ? highCritical.toLocaleString() : '—',
      subtext: summary
        ? `${summary.severity_breakdown.critical ?? 0} Crit · ${summary.severity_breakdown.high ?? 0} High`
        : 'Data unavailable',
      icon: Activity,
      iconColor: 'text-[#EF6262]',
    },
  ];

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <div
            key={card.label}
            className="rounded-md border border-[#253241] bg-[#141C26] p-4 transition-colors hover:border-[#334457]"
          >
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] font-medium uppercase tracking-wider text-[#8998A9]">
                {card.label}
              </span>
              <Icon className={`h-3.5 w-3.5 ${card.iconColor}`} />
            </div>
            <div className="mt-2 font-display text-2xl font-bold tracking-tight text-[#EDF2F7] tabular-nums">
              {card.value}
            </div>
            <div className="mt-1 font-mono text-[11px] text-[#8998A9] tabular-nums">
              {card.subtext}
            </div>
          </div>
        );
      })}
    </div>
  );
}
