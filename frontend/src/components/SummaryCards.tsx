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
      tileClass: 'border-gold/30 bg-gold/10 text-gold',
      glowClass: 'bg-gold/20',
    },
    {
      label: 'Detection Activity',
      value: summary ? summary.total_detections.toLocaleString() : '—',
      subtext: summary
        ? `VIIRS ${(summary.source_breakdown.firms_viirs ?? 0).toLocaleString()} · CV ${summary.source_breakdown.cv_camera ?? 0} · IoT ${summary.source_breakdown.iot_sensor ?? 0}`
        : 'Data unavailable',
      icon: Radio,
      tileClass: 'border-coral/30 bg-coral/10 text-coral',
      glowClass: 'bg-coral/20',
    },
    {
      label: 'Pending Alerts',
      value: summary ? summary.pending_alerts.toLocaleString() : '—',
      subtext: summary
        ? `${summary.total_alerts.toLocaleString()} total · Operator review`
        : 'Data unavailable',
      icon: Bell,
      tileClass: 'border-sun/25 bg-sun/10 text-sun',
      glowClass: 'bg-sun/15',
    },
    {
      label: 'High / Critical',
      value: summary ? highCritical.toLocaleString() : '—',
      subtext: summary
        ? `${summary.severity_breakdown.critical ?? 0} Crit · ${summary.severity_breakdown.high ?? 0} High`
        : 'Data unavailable',
      icon: Activity,
      tileClass: 'border-crimson/30 bg-crimson/10 text-crimson',
      glowClass: 'bg-crimson/20',
    },
  ];

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <div
            key={card.label}
            className="amber-panel amber-kpi amber-panel-interactive group"
          >
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute -bottom-10 -right-8 h-24 w-24 rounded-full opacity-50 blur-2xl transition-opacity duration-500 group-hover:opacity-90 ${card.glowClass}`}
            />
            <div className="relative flex items-center justify-between gap-3">
              <span className="font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-ink-faint">
                {card.label}
              </span>
              <span
                className={`flex h-8 w-8 items-center justify-center rounded-lg border transition-[translate,scale] duration-500 ease-out-expo group-hover:-translate-y-0.5 group-hover:scale-105 ${card.tileClass}`}
              >
                <Icon aria-hidden="true" className="h-4 w-4" strokeWidth={1.9} />
              </span>
            </div>
            <div className="relative mt-2.5 font-display text-[1.9rem] font-semibold leading-none tracking-[-0.02em] text-ink tabular-nums">
              {card.value}
            </div>
            <div className="relative mt-2 font-mono text-[10.5px] leading-4 text-ink-muted tabular-nums">
              {card.subtext}
            </div>
          </div>
        );
      })}
    </div>
  );
}
