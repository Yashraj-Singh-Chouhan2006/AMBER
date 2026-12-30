import type { DashboardSummary } from '../types/amber';

interface SummaryCardsProps {
  summary: DashboardSummary | null;
}

export function SummaryCards({ summary }: SummaryCardsProps) {
  const highCritical = summary
    ? (summary.severity_breakdown.high ?? 0) + (summary.severity_breakdown.critical ?? 0)
    : 0;

  const items = [
    {
      index: '01',
      label: 'Active Incidents',
      value: summary ? summary.active_incidents.toLocaleString() : '—',
      subtext: summary
        ? `${summary.total_incidents.toLocaleString()} total · ${summary.simulated_incidents} simulated`
        : 'Data unavailable',
    },
    {
      index: '02',
      label: 'Detection Activity',
      value: summary ? summary.total_detections.toLocaleString() : '—',
      subtext: summary
        ? `VIIRS ${(summary.source_breakdown.firms_viirs ?? 0).toLocaleString()} · CV ${summary.source_breakdown.cv_camera ?? 0} · IoT ${summary.source_breakdown.iot_sensor ?? 0}`
        : 'Data unavailable',
    },
    {
      index: '03',
      label: 'Pending Alerts',
      value: summary ? summary.pending_alerts.toLocaleString() : '—',
      subtext: summary
        ? `${summary.total_alerts.toLocaleString()} total · Operator review`
        : 'Data unavailable',
    },
    {
      index: '04',
      label: 'High / Critical',
      value: summary ? highCritical.toLocaleString() : '—',
      subtext: summary
        ? `${summary.severity_breakdown.critical ?? 0} Crit · ${summary.severity_breakdown.high ?? 0} High`
        : 'Data unavailable',
    },
  ];

  return (
    <div className="grid grid-cols-1 divide-y divide-[#EDE3DA]/12 border border-[#EDE3DA]/14 bg-[#121110]/85 backdrop-blur-md sm:grid-cols-2 sm:divide-y-0 xl:grid-cols-4 xl:divide-x">
      {items.map((item) => (
        <div
          key={item.label}
          className="group relative flex items-start gap-4 px-5 py-4 transition-colors hover:bg-[#1F1815]/75"
        >
          <span className="font-display text-3xl font-light leading-none text-[#C5794B] tabular-nums">
            {item.index}
          </span>
          <div className="min-w-0 flex-1 border-l border-[#EDE3DA]/20 pl-4">
            <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#847469]">
              {item.label}
            </div>
            <div className="font-display mt-1.5 text-2xl font-semibold leading-none tracking-[-0.02em] text-[#EDE3DA] tabular-nums">
              {item.value}
            </div>
            <div className="mt-1.5 font-mono text-[10.5px] leading-4 text-[#B8A99D] tabular-nums">
              {item.subtext}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
